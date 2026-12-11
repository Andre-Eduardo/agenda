import {Injectable} from '@nestjs/common';
import {
    AppointmentSeriesCancelScope,
    AppointmentSeriesDto,
    AppointmentSeriesOccurrenceDto,
    AppointmentSeriesPreviewDto,
    type CancelAppointmentSeriesDto,
    type CreateAppointmentSeriesDto,
    HARD_OCCURRENCE_STATUSES,
    type PreviewAppointmentSeriesDto,
    SeriesOccurrenceStatus,
} from '@application/appointment-series/dtos';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {HolidayCalendarService} from '@application/holiday/services/holiday-calendar.service';
import {AgendaAccessChecker} from '@application/professional-agenda-access/services';
import type {Actor} from '@domain/@shared/actor';
import {InvalidInputException, PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {fromZonedParts, toZonedParts} from '@domain/@shared/utils';
import {AppointmentSeriesRepository} from '@domain/appointment-series/appointment-series.repository';
import {AppointmentSeries, type AppointmentSeriesId} from '@domain/appointment-series/entities';
import {planSeriesDates} from '@domain/appointment-series/series-dates';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {Appointment, AppointmentStatus} from '@domain/appointment/entities';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import type {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import type {HolidayOccurrence} from '@domain/holiday/national-holidays';
import {type PatientPackage, PatientPackageStatus} from '@domain/patient-package/entities';
import {PatientPackageRepository} from '@domain/patient-package/patient-package.repository';
import {PatientSubscriptionRepository} from '@domain/patient-subscription/patient-subscription.repository';
import {PatientRepository} from '@domain/patient/patient.repository';
import type {ScheduledProcedure} from '@domain/procedure/procedure.entity';
import type {MemberBlock, WorkingHours} from '@domain/professional/entities';
import {MemberBlockRepository} from '@domain/professional/member-block.repository';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {WorkingHoursRepository} from '@domain/professional/working-hours.repository';
import type {RoomId} from '@domain/room/entities';
import {RoomRepository} from '@domain/room/room.repository';

const DAY_MS = 86_400_000;
/** Até onde olhar feriados quando a regra usa `count`: o limite de datas geradas. */
const HOLIDAY_LOOKAHEAD_DAYS = 2 * 366;

/** Sessões que ainda podem ser canceladas por uma ação de série. */
const CANCELLABLE_STATUSES: readonly AppointmentStatus[] = [AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED];

const ACTIVE_STATUSES: readonly AppointmentStatus[] = [
    AppointmentStatus.SCHEDULED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.ARRIVED,
    AppointmentStatus.CALLED,
    AppointmentStatus.IN_PROGRESS,
];

type PlannedOccurrence = {
    index: number | null;
    date: string;
    startAt: Date;
    endAt: Date;
    status: SeriesOccurrenceStatus;
    skipped: boolean;
    holiday: HolidayOccurrence | null;
};

type SeriesPlan = {
    occurrences: PlannedOccurrence[];
    durationMinutes: number;
    procedure: ScheduledProcedure | null;
    roomId: RoomId | null;
    patientPackage: PatientPackage | null;
    packageAvailableCredits: number | null;
};

function addDays(date: string, days: number): string {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Série de sessões (F18): prévia, criação em uma transação e cancelamento por escopo. A prévia e
 * a criação usam o mesmo plano, então o que a prévia mostra é o que será criado.
 */
@Injectable()
export class AppointmentSeriesService {
    constructor(
        private readonly seriesRepository: AppointmentSeriesRepository,
        private readonly appointmentRepository: AppointmentRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly clinicRepository: ClinicRepository,
        private readonly patientRepository: PatientRepository,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly roomRepository: RoomRepository,
        private readonly workingHoursRepository: WorkingHoursRepository,
        private readonly memberBlockRepository: MemberBlockRepository,
        private readonly patientPackageRepository: PatientPackageRepository,
        private readonly patientSubscriptionRepository: PatientSubscriptionRepository,
        private readonly agendaAccessChecker: AgendaAccessChecker,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly scheduledProcedure: ResolveScheduledProcedureService,
        private readonly holidayCalendar: HolidayCalendarService,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async preview(actor: Actor, payload: PreviewAppointmentSeriesDto): Promise<AppointmentSeriesPreviewDto> {
        const plan = await this.plan(actor, payload);

        return this.toPreview(plan);
    }

    @Transactional()
    async create(actor: Actor, payload: CreateAppointmentSeriesDto): Promise<AppointmentSeriesDto> {
        // O lock vem antes do plano: as consultas de conflito do plano já enxergam o estado final.
        await this.appointmentRepository.lockMemberSchedule(payload.attendedByMemberId);

        const plan = await this.plan(actor, payload);
        const kept = plan.occurrences.filter((occurrence) => !occurrence.skipped);

        if (kept.some((occurrence) => HARD_OCCURRENCE_STATUSES.includes(occurrence.status))) {
            throw new PreconditionException('appointment_series.conflict');
        }

        if (
            !payload.confirmOutsideAvailability &&
            kept.some((occurrence) => occurrence.status !== SeriesOccurrenceStatus.OK)
        ) {
            throw new PreconditionException('appointment_series.availability_warning');
        }

        if (plan.packageAvailableCredits !== null && kept.length > plan.packageAvailableCredits) {
            throw new PreconditionException('appointment_series.package_insufficient_credits');
        }

        const series = AppointmentSeries.create({
            clinicId: actor.clinicId,
            patientId: payload.patientId,
            attendedByMemberId: payload.attendedByMemberId,
            createdByMemberId: actor.clinicMemberId,
            procedureId: plan.procedure?.id ?? null,
            weekdays: [...new Set(payload.weekdays)],
            time: payload.time,
            durationMinutes: plan.durationMinutes,
            startDate: payload.startDate,
            count: payload.count ?? null,
            until: payload.until ?? null,
            skipHolidays: payload.skipHolidays,
            totalSessions: kept.length,
            patientPackageId: plan.patientPackage?.id ?? null,
            patientSubscriptionId: payload.patientSubscriptionId ?? null,
        });

        await this.seriesRepository.save(series);

        const appointments = kept.map((occurrence, position) =>
            Appointment.create({
                clinicId: actor.clinicId,
                patientId: payload.patientId,
                attendedByMemberId: payload.attendedByMemberId,
                createdByMemberId: actor.clinicMemberId,
                startAt: occurrence.startAt,
                endAt: occurrence.endAt,
                durationMinutes: plan.durationMinutes,
                procedure: plan.procedure,
                type: payload.type,
                note: payload.note ?? null,
                roomId: plan.roomId,
                seriesId: series.id,
                seriesIndex: position + 1,
            })
        );

        for (const appointment of appointments) {
            await this.appointmentRepository.save(appointment);
        }

        for (const appointment of appointments) {
            this.eventDispatcher.dispatch(actor, appointment);
        }

        return new AppointmentSeriesDto(series, appointments);
    }

    async get(actor: Actor, id: AppointmentSeriesId): Promise<AppointmentSeriesDto> {
        const series = await this.findSeries(actor.clinicId, id);

        await this.patientAccessChecker.assertCanAccess(actor, series.patientId, 'appointment');

        const appointments = await this.seriesRepository.findAppointments(actor.clinicId, id);

        return new AppointmentSeriesDto(series, appointments);
    }

    @Transactional()
    async cancel(
        actor: Actor,
        id: AppointmentSeriesId,
        {scope, appointmentId, reason}: CancelAppointmentSeriesDto
    ): Promise<AppointmentSeriesDto> {
        const series = await this.findSeries(actor.clinicId, id);

        await this.agendaAccessChecker.assertCanManage(actor, series.attendedByMemberId);
        await this.patientAccessChecker.assertCanAccess(actor, series.patientId, 'appointment');

        const appointments = await this.seriesRepository.findAppointments(actor.clinicId, id);
        const anchor = appointmentId == null ? null : appointments.find((item) => item.id.equals(appointmentId));

        if (appointmentId != null && anchor == null) {
            throw new ResourceNotFoundException(
                'appointment_series.appointment_not_in_series',
                appointmentId.toString()
            );
        }

        if (scope !== AppointmentSeriesCancelScope.ALL && anchor == null) {
            throw new InvalidInputException('appointment_series.appointment_required', [
                {field: 'appointmentId', reason: 'Inform the session to start from.'},
            ]);
        }

        const targets = this.cancelTargets(scope, appointments, anchor ?? null);

        for (const appointment of targets) {
            const fromStatus = appointment.status;

            appointment.cancel(reason);
            await this.appointmentRepository.saveStatusTransition(
                appointment,
                fromStatus,
                actor,
                appointment.canceledReason
            );
        }

        const stillActive = appointments.some((appointment) => ACTIVE_STATUSES.includes(appointment.status));

        if (!stillActive && scope !== AppointmentSeriesCancelScope.ONE) {
            series.cancel();
            await this.seriesRepository.save(series);
        }

        for (const appointment of targets) {
            this.eventDispatcher.dispatch(actor, appointment);
        }

        return new AppointmentSeriesDto(series, appointments);
    }

    private cancelTargets(
        scope: AppointmentSeriesCancelScope,
        appointments: Appointment[],
        anchor: Appointment | null
    ): Appointment[] {
        if (scope === AppointmentSeriesCancelScope.ONE) {
            return anchor === null ? [] : [anchor];
        }

        const fromIndex = scope === AppointmentSeriesCancelScope.FOLLOWING ? (anchor?.seriesIndex ?? 0) : 0;

        return appointments.filter(
            (appointment) =>
                (appointment.seriesIndex ?? 0) >= fromIndex && CANCELLABLE_STATUSES.includes(appointment.status)
        );
    }

    private async findSeries(clinicId: ClinicId, id: AppointmentSeriesId): Promise<AppointmentSeries> {
        const series = await this.seriesRepository.findById(clinicId, id);

        if (series === null) {
            throw new ResourceNotFoundException('appointment_series.not_found', id.toString());
        }

        return series;
    }

    private toPreview(plan: SeriesPlan): AppointmentSeriesPreviewDto {
        const kept = plan.occurrences.filter((occurrence) => !occurrence.skipped);

        return new AppointmentSeriesPreviewDto({
            occurrences: plan.occurrences.map(
                (occurrence) =>
                    new AppointmentSeriesOccurrenceDto({
                        index: occurrence.index,
                        date: occurrence.date,
                        startAt: occurrence.startAt.toISOString(),
                        endAt: occurrence.endAt.toISOString(),
                        status: occurrence.status,
                        skipped: occurrence.skipped,
                        holidayName: occurrence.holiday?.name ?? null,
                    })
            ),
            totalSessions: kept.length,
            blockingCount: kept.filter((occurrence) => HARD_OCCURRENCE_STATUSES.includes(occurrence.status)).length,
            warningCount: kept.filter(
                (occurrence) =>
                    occurrence.status !== SeriesOccurrenceStatus.OK &&
                    !HARD_OCCURRENCE_STATUSES.includes(occurrence.status)
            ).length,
            packageAvailableCredits: plan.packageAvailableCredits,
            exceedsPackage: plan.packageAvailableCredits !== null && kept.length > plan.packageAvailableCredits,
        });
    }

    private async plan(actor: Actor, payload: PreviewAppointmentSeriesDto): Promise<SeriesPlan> {
        const {attendedByMemberId, patientId} = payload;
        const attendedBy = await this.clinicMemberRepository.findById(attendedByMemberId);

        if (attendedBy === null || !attendedBy.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException('clinic_member.not_found', attendedByMemberId.toString());
        }

        await this.agendaAccessChecker.assertCanManage(actor, attendedByMemberId);

        const patient = await this.patientRepository.findById(patientId, actor.clinicId);

        if (patient === null) {
            throw new ResourceNotFoundException('patient.not_found', patientId.toString());
        }

        await this.patientAccessChecker.assertCanAccess(actor, patientId, 'appointment');

        const firstStart = fromZonedParts(payload.startDate, payload.time);
        const {endAt: firstEnd, procedure} = await this.scheduledProcedure.resolve(actor, {
            startAt: firstStart,
            endAt:
                payload.durationMinutes === undefined
                    ? undefined
                    : new Date(firstStart.getTime() + payload.durationMinutes * 60_000),
            procedureId: payload.procedureId,
        });
        const durationMinutes = Math.round((firstEnd.getTime() - firstStart.getTime()) / 60_000);

        if (durationMinutes < 1) {
            throw new InvalidInputException('appointment_series.invalid_duration');
        }

        const lastPossibleDate = payload.until ?? addDays(payload.startDate, HOLIDAY_LOOKAHEAD_DAYS);
        const holidays = await this.holidayCalendar.blockingByDate(actor.clinicId, payload.startDate, lastPossibleDate);
        const userSkips = new Set(payload.skipDates);
        const dates = planSeriesDates(
            {
                startDate: payload.startDate,
                weekdays: payload.weekdays,
                count: payload.count ?? null,
                until: payload.until ?? null,
            },
            (date) => userSkips.has(date) || (payload.skipHolidays && holidays.has(date)),
            payload.extendOnSkip
        );

        const roomId = await this.resolveRoom(actor.clinicId, attendedByMemberId, payload.roomId ?? null);
        const occurrences = await this.evaluate(attendedByMemberId, roomId, dates, payload.time, durationMinutes, {
            holidays,
            userSkips,
        });
        const {patientPackage, packageAvailableCredits} = await this.resolvePackage(actor, payload);

        await this.assertSubscription(actor, payload);

        return {occurrences, durationMinutes, procedure, roomId, patientPackage, packageAvailableCredits};
    }

    private async evaluate(
        memberId: ClinicMemberId,
        roomId: RoomId | null,
        dates: Array<{date: string; skipped: boolean}>,
        time: string,
        durationMinutes: number,
        {holidays, userSkips}: {holidays: Map<string, HolidayOccurrence>; userSkips: Set<string>}
    ): Promise<PlannedOccurrence[]> {
        const now = new Date();
        const windows = dates.map(({date}) => {
            const startAt = fromZonedParts(date, time);

            return {startAt, endAt: new Date(startAt.getTime() + durationMinutes * 60_000)};
        });
        const first = windows.at(0);
        const last = windows.at(-1);
        const blocks =
            first === undefined || last === undefined
                ? []
                : await this.memberBlockRepository.findByMember(memberId, {startAt: first.startAt, endAt: last.endAt});
        const workingHoursByDay = new Map<number, WorkingHours[]>();
        const occurrences: PlannedOccurrence[] = [];
        let index = 0;

        for (const [position, {date, skipped}] of dates.entries()) {
            const {startAt, endAt} = windows[position];
            const holiday = holidays.get(date) ?? null;

            if (skipped) {
                occurrences.push({
                    index: null,
                    date,
                    startAt,
                    endAt,
                    status:
                        userSkips.has(date) || holiday === null
                            ? SeriesOccurrenceStatus.SKIPPED
                            : SeriesOccurrenceStatus.HOLIDAY,
                    skipped: true,
                    holiday,
                });

                continue;
            }

            index++;

            const status = await this.statusOf(memberId, roomId, startAt, endAt, {
                now,
                holiday,
                blocks,
                workingHoursByDay,
            });

            occurrences.push({index, date, startAt, endAt, status, skipped: false, holiday});
        }

        return occurrences;
    }

    private async statusOf(
        memberId: ClinicMemberId,
        roomId: RoomId | null,
        startAt: Date,
        endAt: Date,
        context: {
            now: Date;
            holiday: HolidayOccurrence | null;
            blocks: MemberBlock[];
            workingHoursByDay: Map<number, WorkingHours[]>;
        }
    ): Promise<SeriesOccurrenceStatus> {
        if (startAt < context.now) return SeriesOccurrenceStatus.PAST;

        const conflicts = await this.appointmentRepository.findConflicts(memberId, startAt, endAt);
        const roomConflicts =
            roomId === null ? [] : await this.appointmentRepository.findRoomConflicts(roomId, startAt, endAt);

        if (conflicts.length > 0 || roomConflicts.length > 0) return SeriesOccurrenceStatus.CONFLICT;

        if (context.holiday !== null) return SeriesOccurrenceStatus.HOLIDAY;

        if (context.blocks.some((block) => block.overlaps(startAt, endAt))) return SeriesOccurrenceStatus.MEMBER_BLOCK;

        const {dayOfWeek} = toZonedParts(startAt);
        let workingHours = context.workingHoursByDay.get(dayOfWeek);

        if (workingHours === undefined) {
            workingHours = await this.workingHoursRepository.findByMemberAndDay(memberId, dayOfWeek);
            context.workingHoursByDay.set(dayOfWeek, workingHours);
        }

        if (workingHours.length > 0 && !workingHours.some((window) => window.coversInterval(startAt, endAt))) {
            return SeriesOccurrenceStatus.OUTSIDE_WORKING_HOURS;
        }

        return SeriesOccurrenceStatus.OK;
    }

    private async resolvePackage(
        actor: Actor,
        payload: PreviewAppointmentSeriesDto
    ): Promise<{patientPackage: PatientPackage | null; packageAvailableCredits: number | null}> {
        if (payload.patientPackageId == null) {
            return {patientPackage: null, packageAvailableCredits: null};
        }

        const patientPackage = await this.patientPackageRepository.findById(payload.patientPackageId);

        if (
            patientPackage === null ||
            !patientPackage.clinicId.equals(actor.clinicId) ||
            !patientPackage.patientId.equals(payload.patientId)
        ) {
            throw new ResourceNotFoundException('patient_package.not_found', payload.patientPackageId.toString());
        }

        if (patientPackage.status !== PatientPackageStatus.ACTIVE) {
            throw new PreconditionException('appointment_series.package_inactive');
        }

        const reserved = await this.seriesRepository.countReservedPackageSessions(patientPackage.id);

        return {patientPackage, packageAvailableCredits: Math.max(0, patientPackage.remainingCredits - reserved)};
    }

    private async assertSubscription(actor: Actor, payload: PreviewAppointmentSeriesDto): Promise<void> {
        if (payload.patientSubscriptionId == null) return;

        const subscription = await this.patientSubscriptionRepository.findById(payload.patientSubscriptionId);

        if (
            subscription === null ||
            !subscription.clinicId.equals(actor.clinicId) ||
            !subscription.patientId.equals(payload.patientId)
        ) {
            throw new ResourceNotFoundException(
                'patient_subscription.not_found',
                payload.patientSubscriptionId.toString()
            );
        }
    }

    private async resolveRoom(
        clinicId: ClinicId,
        attendedByMemberId: ClinicMemberId,
        requestedRoomId: RoomId | null
    ): Promise<RoomId | null> {
        const clinic = await this.clinicRepository.findById(clinicId);

        if (clinic === null || !clinic.roomManagementEnabled) return null;

        if (requestedRoomId !== null) {
            const room = await this.roomRepository.findById(requestedRoomId);

            if (room === null || !room.clinicId.equals(clinicId)) {
                throw new ResourceNotFoundException('room.not_found', requestedRoomId.toString());
            }

            return requestedRoomId;
        }

        const professional = await this.professionalRepository.findByClinicMemberId(attendedByMemberId);

        return professional?.defaultRoomId ?? null;
    }
}
