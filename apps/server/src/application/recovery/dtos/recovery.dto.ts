import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {AppointmentId} from '@domain/appointment/entities';
import {PatientId} from '@domain/patient/entities';
import {
    type RecoveryAction,
    RecoveryActionStatus,
    RecoveryChannel,
    RecoveryQueue,
    RECOVERY_NOTE_MAX_LENGTH,
} from '@domain/recovery/entities';
import type {RecoveryItem, RecoverySummary} from '@domain/recovery/recovery.repository';

export const listRecoverySchema = z.object({
    queue: z.nativeEnum(RecoveryQueue),
    limit: z.coerce.number().int().min(1).max(200).default(100),
});

export class ListRecoveryDto extends createZodDto(listRecoverySchema) {}

export const recordRecoveryActionSchema = z.object({
    patientId: entityId(PatientId),
    appointmentId: entityId(AppointmentId).nullish(),
    queue: z.nativeEnum(RecoveryQueue),
    status: z.nativeEnum(RecoveryActionStatus),
    channel: z.nativeEnum(RecoveryChannel),
    note: z.string().trim().max(RECOVERY_NOTE_MAX_LENGTH).nullish(),
});

export class RecordRecoveryActionDto extends createZodDto(recordRecoveryActionSchema) {}

/** Canais pelos quais o sistema envia mensagem (WhatsApp, SMS, e-mail). */
export const SENDABLE_CHANNELS = [RecoveryChannel.WHATSAPP, RecoveryChannel.SMS, RecoveryChannel.EMAIL] as const;

export const sendRecoveryMessageSchema = z.object({
    queue: z.nativeEnum(RecoveryQueue),
    appointmentId: entityId(AppointmentId).nullish(),
    channel: z.enum(SENDABLE_CHANNELS),
    message: z
        .string()
        .trim()
        .min(1)
        .max(1000)
        .nullish()
        .openapi({description: 'Text to send. Defaults to the ready-made message of the queue.'}),
});

export class SendRecoveryMessageDto extends createZodDto(sendRecoveryMessageSchema) {}

@ApiSchema({name: 'RecoveryItem'})
export class RecoveryItemDto {
    @ApiProperty({enum: RecoveryQueue, enumName: 'RecoveryQueue'})
    queue: RecoveryQueue;

    @ApiProperty({format: 'uuid'})
    patientId: string;

    @ApiProperty()
    patientName: string;

    @ApiProperty({type: String, nullable: true})
    patientPhone: string | null;

    @ApiProperty({type: String, nullable: true})
    patientEmail: string | null;

    @ApiProperty({type: String, format: 'uuid', nullable: true})
    appointmentId: string | null;

    @ApiProperty({type: String, format: 'uuid', nullable: true})
    attendedByMemberId: string | null;

    @ApiProperty({
        format: 'date-time',
        description: 'NO_SHOW: missed visit; OVERDUE_RETURN: when the return became due; UNCONFIRMED: visit start',
    })
    referenceAt: string;

    @ApiProperty({type: String, nullable: true})
    procedureName: string | null;

    @ApiProperty({type: Number, nullable: true, description: 'Potential value in BRL (procedure price)'})
    valueBrl: number | null;

    @ApiProperty({description: 'Ready-made message for this item'})
    suggestedMessage: string;

    constructor(item: RecoveryItem, suggestedMessage: string) {
        this.queue = item.queue;
        this.patientId = item.patientId.toString();
        this.patientName = item.patientName;
        this.patientPhone = item.patientPhone;
        this.patientEmail = item.patientEmail;
        this.appointmentId = item.appointmentId?.toString() ?? null;
        this.attendedByMemberId = item.attendedByMemberId?.toString() ?? null;
        this.referenceAt = item.referenceAt.toISOString();
        this.procedureName = item.procedureName;
        this.valueBrl = item.valueCents === null ? null : brlFromCents(item.valueCents);
        this.suggestedMessage = suggestedMessage;
    }
}

@ApiSchema({name: 'RecoveryQueueList'})
export class RecoveryQueueListDto {
    @ApiProperty({enum: RecoveryQueue, enumName: 'RecoveryQueue'})
    queue: RecoveryQueue;

    @ApiProperty({description: 'Items in the queue (the list may be cut at the limit)'})
    total: number;

    @ApiProperty({description: 'Potential value of the whole queue in BRL'})
    potentialBrl: number;

    @ApiProperty({type: [RecoveryItemDto]})
    items: RecoveryItemDto[];

    constructor(queue: RecoveryQueue, total: number, valueCents: number, items: RecoveryItemDto[]) {
        this.queue = queue;
        this.total = total;
        this.potentialBrl = brlFromCents(valueCents);
        this.items = items;
    }
}

@ApiSchema({name: 'RecoveryQueueCount'})
export class RecoveryQueueCountDto {
    @ApiProperty()
    count: number;

    @ApiProperty()
    potentialBrl: number;

    constructor(count: number, valueCents: number) {
        this.count = count;
        this.potentialBrl = brlFromCents(valueCents);
    }
}

@ApiSchema({name: 'RecoverySummary'})
export class RecoverySummaryDto {
    @ApiProperty({type: RecoveryQueueCountDto})
    noShow: RecoveryQueueCountDto;

    @ApiProperty({type: RecoveryQueueCountDto})
    overdueReturn: RecoveryQueueCountDto;

    @ApiProperty({type: RecoveryQueueCountDto})
    unconfirmed: RecoveryQueueCountDto;

    constructor(summary: RecoverySummary) {
        const count = (queue: RecoveryQueue) =>
            new RecoveryQueueCountDto(summary[queue].count, summary[queue].valueCents);

        this.noShow = count(RecoveryQueue.NO_SHOW);
        this.overdueReturn = count(RecoveryQueue.OVERDUE_RETURN);
        this.unconfirmed = count(RecoveryQueue.UNCONFIRMED);
    }
}

@ApiSchema({name: 'RecoveryAction'})
export class RecoveryActionDto {
    @ApiProperty({format: 'uuid'})
    id: string;

    @ApiProperty({format: 'uuid'})
    patientId: string;

    @ApiProperty({type: String, format: 'uuid', nullable: true})
    appointmentId: string | null;

    @ApiProperty({enum: RecoveryQueue, enumName: 'RecoveryQueue'})
    queue: RecoveryQueue;

    @ApiProperty({enum: RecoveryActionStatus, enumName: 'RecoveryActionStatus'})
    status: RecoveryActionStatus;

    @ApiProperty({enum: RecoveryChannel, enumName: 'RecoveryChannel'})
    channel: RecoveryChannel;

    @ApiProperty({type: String, nullable: true})
    note: string | null;

    @ApiProperty({format: 'uuid'})
    memberId: string;

    @ApiProperty({format: 'date-time'})
    createdAt: string;

    constructor(action: RecoveryAction) {
        this.id = action.id.toString();
        this.patientId = action.patientId.toString();
        this.appointmentId = action.appointmentId?.toString() ?? null;
        this.queue = action.queue;
        this.status = action.status;
        this.channel = action.channel;
        this.note = action.note;
        this.memberId = action.memberId.toString();
        this.createdAt = action.createdAt.toISOString();
    }
}
