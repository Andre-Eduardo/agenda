import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {datetime, entityId} from '@application/@shared/validation/schemas';
import {localDate} from '@application/holiday/dtos/holiday.dto';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {PatientId} from '@domain/patient/entities';
import {ProcedureId} from '@domain/procedure/procedure.entity';
import {
    DayPeriod,
    WAITLIST_NOTE_MAX_LENGTH,
    type WaitlistOffer,
    WaitlistOfferChannel,
    WaitlistOfferOutcome,
    type WaitlistSlot,
    WaitlistStatus,
} from '@domain/waitlist/entities';
import type {WaitlistEntryView} from '@domain/waitlist/waitlist.repository';

const preferencesSchema = z.object({
    professionalMemberId: entityId(ClinicMemberId)
        .nullish()
        .openapi({description: 'Wanted professional; empty = any professional'}),
    procedureId: entityId(ProcedureId).nullish(),
    weekdays: z
        .array(z.number().int().min(0).max(6))
        .max(7)
        .default([])
        .openapi({description: 'Accepted weekdays, 0 (Sunday) to 6; empty = any day'}),
    periods: z.array(z.nativeEnum(DayPeriod)).max(3).default([]).openapi({description: 'Empty = any period'}),
    earliestDate: localDate.nullish().openapi({description: 'Do not offer before this local date'}),
    note: z.string().trim().max(WAITLIST_NOTE_MAX_LENGTH).nullish(),
});

export const createWaitlistEntrySchema = preferencesSchema.extend({patientId: entityId(PatientId)});

export class CreateWaitlistEntryDto extends createZodDto(createWaitlistEntrySchema) {}
export class UpdateWaitlistEntryDto extends createZodDto(preferencesSchema) {}

export const listWaitlistSchema = z.object({
    status: z.enum(['waiting', 'all']).default('waiting'),
    patientId: entityId(PatientId).nullish(),
});

export class ListWaitlistDto extends createZodDto(listWaitlistSchema) {}

const slotSchema = z.object({
    memberId: entityId(ClinicMemberId),
    startAt: datetime,
    endAt: datetime,
    procedureId: entityId(ProcedureId).nullish(),
    sourceAppointmentId: entityId(AppointmentId).nullish(),
});

export const sendWaitlistOffersSchema = z.object({
    slot: slotSchema,
    entryIds: z.array(z.string().uuid()).min(1).max(50),
    channel: z.nativeEnum(WaitlistOfferChannel),
    message: z
        .string()
        .trim()
        .min(1)
        .max(1000)
        .nullish()
        .openapi({description: 'Text to send. Defaults to the ready-made offer message.'}),
});

export class SendWaitlistOffersDto extends createZodDto(sendWaitlistOffersSchema) {}

@ApiSchema({name: 'WaitlistEntry'})
export class WaitlistEntryDto {
    @ApiProperty({format: 'uuid'}) id: string;
    @ApiProperty({format: 'uuid'}) patientId: string;
    @ApiProperty() patientName: string;
    @ApiProperty({type: String, nullable: true}) patientPhone: string | null;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) professionalMemberId: string | null;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) procedureId: string | null;
    @ApiProperty({type: [Number]}) weekdays: number[];
    @ApiProperty({enum: DayPeriod, enumName: 'DayPeriod', isArray: true}) periods: DayPeriod[];
    @ApiProperty({type: String, format: 'date', nullable: true}) earliestDate: string | null;
    @ApiProperty({type: String, nullable: true}) note: string | null;
    @ApiProperty({enum: WaitlistStatus, enumName: 'WaitlistStatus'}) status: WaitlistStatus;
    @ApiProperty({format: 'date-time'}) createdAt: string;

    constructor({entry, patientName, patientPhone}: WaitlistEntryView) {
        this.id = entry.id.toString();
        this.patientId = entry.patientId.toString();
        this.patientName = patientName;
        this.patientPhone = patientPhone;
        this.professionalMemberId = entry.professionalMemberId?.toString() ?? null;
        this.procedureId = entry.procedureId?.toString() ?? null;
        this.weekdays = [...entry.weekdays];
        this.periods = [...entry.periods];
        this.earliestDate = entry.earliestDate;
        this.note = entry.note;
        this.status = entry.status;
        this.createdAt = entry.createdAt.toISOString();
    }
}

@ApiSchema({name: 'WaitlistEntryList'})
export class WaitlistEntryListDto {
    @ApiProperty({type: [WaitlistEntryDto]}) data: WaitlistEntryDto[];

    constructor(data: WaitlistEntryDto[]) {
        this.data = data;
    }
}

@ApiSchema({name: 'WaitlistOffer'})
export class WaitlistOfferDto {
    @ApiProperty({format: 'uuid'}) id: string;
    @ApiProperty({format: 'uuid'}) entryId: string;
    @ApiProperty({format: 'uuid'}) patientId: string;
    @ApiProperty({format: 'uuid'}) memberId: string;
    @ApiProperty({format: 'date-time'}) slotStart: string;
    @ApiProperty({format: 'date-time'}) slotEnd: string;
    @ApiProperty({enum: WaitlistOfferChannel, enumName: 'WaitlistOfferChannel'}) channel: WaitlistOfferChannel;
    @ApiProperty({format: 'date-time'}) sentAt: string;
    @ApiProperty({enum: WaitlistOfferOutcome, enumName: 'WaitlistOfferOutcome'}) outcome: WaitlistOfferOutcome;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) appointmentId: string | null;

    constructor(offer: WaitlistOffer) {
        this.id = offer.id.toString();
        this.entryId = offer.entryId.toString();
        this.patientId = offer.patientId.toString();
        this.memberId = offer.memberId.toString();
        this.slotStart = offer.slotStart.toISOString();
        this.slotEnd = offer.slotEnd.toISOString();
        this.channel = offer.channel;
        this.sentAt = offer.sentAt.toISOString();
        this.outcome = offer.outcome;
        this.appointmentId = offer.appointmentId?.toString() ?? null;
    }
}

@ApiSchema({name: 'WaitlistCandidate'})
export class WaitlistCandidateDto {
    @ApiProperty({format: 'uuid'}) entryId: string;
    @ApiProperty({format: 'uuid'}) patientId: string;
    @ApiProperty() patientName: string;
    @ApiProperty({type: String, nullable: true}) patientPhone: string | null;
    @ApiProperty({description: 'Offers sent to the patient today'}) offersToday: number;
    @ApiProperty({description: 'The patient already got the daily maximum of offers'}) limitReached: boolean;
    @ApiProperty({type: WaitlistOfferDto, nullable: true, description: 'Latest offer of this slot to the patient'})
    offer: WaitlistOfferDto | null;

    constructor(props: WaitlistCandidateDto) {
        this.entryId = props.entryId;
        this.patientId = props.patientId;
        this.patientName = props.patientName;
        this.patientPhone = props.patientPhone;
        this.offersToday = props.offersToday;
        this.limitReached = props.limitReached;
        this.offer = props.offer;
    }
}

@ApiSchema({name: 'WaitlistOpening'})
export class WaitlistOpeningDto {
    @ApiProperty({format: 'uuid'}) memberId: string;
    @ApiProperty({type: String, nullable: true, description: 'Professional name'}) memberName: string | null;
    @ApiProperty({format: 'date-time'}) startAt: string;
    @ApiProperty({format: 'date-time'}) endAt: string;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) procedureId: string | null;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) sourceAppointmentId: string | null;
    @ApiProperty({type: [WaitlistCandidateDto]}) candidates: WaitlistCandidateDto[];

    constructor(slot: WaitlistSlot, memberName: string | null, candidates: WaitlistCandidateDto[]) {
        this.memberId = slot.memberId.toString();
        this.memberName = memberName;
        this.startAt = slot.startAt.toISOString();
        this.endAt = slot.endAt.toISOString();
        this.procedureId = slot.procedureId?.toString() ?? null;
        this.sourceAppointmentId = slot.sourceAppointmentId?.toString() ?? null;
        this.candidates = candidates;
    }
}

@ApiSchema({name: 'WaitlistOpeningList'})
export class WaitlistOpeningListDto {
    @ApiProperty({type: [WaitlistOpeningDto]}) data: WaitlistOpeningDto[];

    constructor(data: WaitlistOpeningDto[]) {
        this.data = data;
    }
}

export enum WaitlistOfferSkipReason {
    NOT_WAITING = 'NOT_WAITING',
    NOT_MATCHING = 'NOT_MATCHING',
    ALREADY_OFFERED = 'ALREADY_OFFERED',
    DAILY_LIMIT = 'DAILY_LIMIT',
    OPTED_OUT = 'OPTED_OUT',
    NO_CONTACT = 'NO_CONTACT',
    SEND_FAILED = 'SEND_FAILED',
}

@ApiSchema({name: 'WaitlistOfferResult'})
export class WaitlistOfferResultDto {
    @ApiProperty({format: 'uuid'}) entryId: string;
    @ApiProperty({type: WaitlistOfferDto, nullable: true}) offer: WaitlistOfferDto | null;
    @ApiProperty({enum: WaitlistOfferSkipReason, enumName: 'WaitlistOfferSkipReason', nullable: true})
    skipped: WaitlistOfferSkipReason | null;

    constructor(entryId: string, offer: WaitlistOfferDto | null, skipped: WaitlistOfferSkipReason | null) {
        this.entryId = entryId;
        this.offer = offer;
        this.skipped = skipped;
    }
}

@ApiSchema({name: 'WaitlistOfferResultList'})
export class WaitlistOfferResultListDto {
    @ApiProperty({type: [WaitlistOfferResultDto]}) data: WaitlistOfferResultDto[];

    constructor(data: WaitlistOfferResultDto[]) {
        this.data = data;
    }
}
