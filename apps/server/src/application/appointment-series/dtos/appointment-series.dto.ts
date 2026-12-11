import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {AppointmentDto} from '@application/appointment/dtos';
import {localDate} from '@application/holiday/dtos';
import {procedureIdSchema} from '@application/procedure/dtos';
import {AppointmentSeries, AppointmentSeriesStatus} from '@domain/appointment-series/entities';
import {MAX_SERIES_OCCURRENCES} from '@domain/appointment-series/series-dates';
import {type Appointment, AppointmentId, AppointmentType} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {PatientPackageId} from '@domain/patient-package/entities';
import {PatientSubscriptionId} from '@domain/patient-subscription/entities';
import {PatientId} from '@domain/patient/entities';
import {RoomId} from '@domain/room/entities';

const seriesRuleShape = {
    patientId: entityId(PatientId),
    attendedByMemberId: entityId(ClinicMemberId),
    type: z.nativeEnum(AppointmentType),
    procedureId: procedureIdSchema.optional(),
    durationMinutes: z
        .number()
        .int()
        .min(1)
        .max(720)
        .optional()
        .openapi({description: "Session length. Defaults to the procedure's duration; required without a procedure"}),
    startDate: localDate.openapi({description: 'First possible day (YYYY-MM-DD, clinic time zone)'}),
    time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Must be HH:mm')
        .openapi({description: 'Local start time (HH:mm)', example: '08:00'}),
    weekdays: z
        .array(z.number().int().min(0).max(6))
        .min(1)
        .max(7)
        .openapi({description: 'Days of the week, 0 (Sunday) to 6 (Saturday)', example: [2, 4]}),
    count: z.number().int().min(1).max(MAX_SERIES_OCCURRENCES).nullish().openapi({description: 'Number of sessions'}),
    until: localDate.nullish().openapi({description: 'Last possible day, instead of count'}),
    skipHolidays: z.boolean().default(true).openapi({description: 'Skip national and clinic holidays'}),
    extendOnSkip: z
        .boolean()
        .default(true)
        .openapi({description: 'Add a session at the end for each skipped date, keeping the total'}),
    skipDates: z
        .array(localDate)
        .max(MAX_SERIES_OCCURRENCES * 2)
        .default([])
        .openapi({description: 'Dates the user chose to skip in the preview'}),
    roomId: entityId(RoomId).nullish(),
    note: z.string().trim().max(2000).nullish(),
    patientPackageId: entityId(PatientPackageId).nullish().openapi({description: 'Package that pays the sessions'}),
    patientSubscriptionId: entityId(PatientSubscriptionId)
        .nullish()
        .openapi({description: 'Subscription that covers the sessions'}),
};

function refineRule(rule: {count?: number | null; until?: string | null; startDate: string}, ctx: z.RefinementCtx) {
    if ((rule.count == null) === (rule.until == null)) {
        ctx.addIssue({code: 'custom', path: ['count'], message: 'Inform either count or until.'});
    }

    if (rule.until != null && rule.until < rule.startDate) {
        ctx.addIssue({code: 'custom', path: ['until'], message: 'until must not be before startDate.'});
    }
}

export const previewAppointmentSeriesSchema = z.object(seriesRuleShape).superRefine(refineRule);

export class PreviewAppointmentSeriesDto extends createZodDto(previewAppointmentSeriesSchema) {}

export const createAppointmentSeriesSchema = z
    .object({
        ...seriesRuleShape,
        confirmOutsideAvailability: z
            .boolean()
            .default(false)
            .openapi({description: 'Book sessions on holidays, outside working hours or during blocks'}),
    })
    .superRefine(refineRule);

export class CreateAppointmentSeriesDto extends createZodDto(createAppointmentSeriesSchema) {}

export enum AppointmentSeriesCancelScope {
    /** Só a sessão escolhida. */
    ONE = 'ONE',
    /** A sessão escolhida e as seguintes. */
    FOLLOWING = 'FOLLOWING',
    /** Todas as sessões ainda não realizadas. */
    ALL = 'ALL',
}

export const cancelAppointmentSeriesSchema = z.object({
    scope: z.nativeEnum(AppointmentSeriesCancelScope),
    appointmentId: entityId(AppointmentId)
        .nullish()
        .openapi({description: 'Session the action starts from. Required for ONE and FOLLOWING'}),
    reason: z.string().trim().min(1).max(500),
});

export class CancelAppointmentSeriesDto extends createZodDto(cancelAppointmentSeriesSchema) {}

export enum SeriesOccurrenceStatus {
    OK = 'OK',
    HOLIDAY = 'HOLIDAY',
    OUTSIDE_WORKING_HOURS = 'OUTSIDE_WORKING_HOURS',
    MEMBER_BLOCK = 'MEMBER_BLOCK',
    /** Já existe consulta do profissional (ou da sala) no horário. Impede criar. */
    CONFLICT = 'CONFLICT',
    /** Horário já passou. Impede criar. */
    PAST = 'PAST',
    /** Pulada pelo usuário na prévia. */
    SKIPPED = 'SKIPPED',
}

/** Estados que impedem criar a série enquanto a data não for pulada. */
export const HARD_OCCURRENCE_STATUSES: readonly SeriesOccurrenceStatus[] = [
    SeriesOccurrenceStatus.CONFLICT,
    SeriesOccurrenceStatus.PAST,
];

@ApiSchema({name: 'AppointmentSeriesOccurrence'})
export class AppointmentSeriesOccurrenceDto {
    @ApiProperty({type: Number, nullable: true, description: 'Session number; null when the date is skipped'})
    index: number | null;

    @ApiProperty({format: 'date'}) date: string;
    @ApiProperty({format: 'date-time'}) startAt: string;
    @ApiProperty({format: 'date-time'}) endAt: string;
    @ApiProperty({enum: SeriesOccurrenceStatus, enumName: 'SeriesOccurrenceStatus'}) status: SeriesOccurrenceStatus;
    @ApiProperty({description: 'Skipped dates do not become appointments'}) skipped: boolean;
    @ApiProperty({type: String, nullable: true}) holidayName: string | null;

    constructor(props: AppointmentSeriesOccurrenceDto) {
        this.index = props.index;
        this.date = props.date;
        this.startAt = props.startAt;
        this.endAt = props.endAt;
        this.status = props.status;
        this.skipped = props.skipped;
        this.holidayName = props.holidayName;
    }
}

@ApiSchema({name: 'AppointmentSeriesPreview'})
export class AppointmentSeriesPreviewDto {
    @ApiProperty({type: () => [AppointmentSeriesOccurrenceDto]})
    occurrences: AppointmentSeriesOccurrenceDto[];

    @ApiProperty({description: 'Sessions that would be created'}) totalSessions: number;
    @ApiProperty({description: 'Sessions blocked by a conflict or in the past'}) blockingCount: number;
    @ApiProperty({description: 'Sessions that need confirmation (holiday, outside hours, block)'})
    warningCount: number;

    @ApiProperty({type: Number, nullable: true, description: 'Package credits not yet reserved by other series'})
    packageAvailableCredits: number | null;

    @ApiProperty({description: 'The series has more sessions than the package credits'}) exceedsPackage: boolean;

    constructor(props: AppointmentSeriesPreviewDto) {
        this.occurrences = props.occurrences;
        this.totalSessions = props.totalSessions;
        this.blockingCount = props.blockingCount;
        this.warningCount = props.warningCount;
        this.packageAvailableCredits = props.packageAvailableCredits;
        this.exceedsPackage = props.exceedsPackage;
    }
}

@ApiSchema({name: 'AppointmentSeries'})
export class AppointmentSeriesDto {
    @ApiProperty({format: 'uuid'}) id: string;
    @ApiProperty({format: 'uuid'}) patientId: string;
    @ApiProperty({format: 'uuid'}) attendedByMemberId: string;
    @ApiProperty({type: [Number]}) weekdays: number[];
    @ApiProperty() time: string;
    @ApiProperty() durationMinutes: number;
    @ApiProperty({format: 'date'}) startDate: string;
    @ApiProperty({type: Number, nullable: true}) count: number | null;
    @ApiProperty({type: String, format: 'date', nullable: true}) until: string | null;
    @ApiProperty() skipHolidays: boolean;
    @ApiProperty() totalSessions: number;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) patientPackageId: string | null;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) patientSubscriptionId: string | null;
    @ApiProperty({enum: AppointmentSeriesStatus, enumName: 'AppointmentSeriesStatus'}) status: AppointmentSeriesStatus;
    @ApiProperty({type: () => [AppointmentDto]}) appointments: AppointmentDto[];

    constructor(series: AppointmentSeries, appointments: Appointment[]) {
        this.id = series.id.toString();
        this.patientId = series.patientId.toString();
        this.attendedByMemberId = series.attendedByMemberId.toString();
        this.weekdays = series.weekdays;
        this.time = series.time;
        this.durationMinutes = series.durationMinutes;
        this.startDate = series.startDate;
        this.count = series.count;
        this.until = series.until;
        this.skipHolidays = series.skipHolidays;
        this.totalSessions = series.totalSessions;
        this.patientPackageId = series.patientPackageId?.toString() ?? null;
        this.patientSubscriptionId = series.patientSubscriptionId?.toString() ?? null;
        this.status = series.status;
        this.appointments = appointments.map((appointment) => new AppointmentDto(appointment));
    }
}
