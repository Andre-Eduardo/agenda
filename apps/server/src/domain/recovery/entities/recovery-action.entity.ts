import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException} from '@domain/@shared/exceptions';
import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';

/** Filas de recuperação (F10). */
export enum RecoveryQueue {
    /** Faltou (ou foi embora sem ser atendido) e não remarcou. */
    NO_SHOW = 'NO_SHOW',
    /** Passou do prazo de retorno do procedimento sem nada marcado. */
    OVERDUE_RETURN = 'OVERDUE_RETURN',
    /** Consulta nos próximos dias ainda não confirmada. */
    UNCONFIRMED = 'UNCONFIRMED',
}

export enum RecoveryActionStatus {
    CONTACTED = 'CONTACTED',
    SCHEDULED = 'SCHEDULED',
    DECLINED = 'DECLINED',
    NO_ANSWER = 'NO_ANSWER',
}

export enum RecoveryChannel {
    PHONE = 'PHONE',
    WHATSAPP = 'WHATSAPP',
    SMS = 'SMS',
    EMAIL = 'EMAIL',
    IN_PERSON = 'IN_PERSON',
}

export const RECOVERY_NOTE_MAX_LENGTH = 500;

export type CreateRecoveryAction = {
    clinicId: ClinicId;
    patientId: PatientId;
    appointmentId: AppointmentId | null;
    queue: RecoveryQueue;
    status: RecoveryActionStatus;
    channel: RecoveryChannel;
    note?: string | null;
    memberId: ClinicMemberId;
};

/**
 * Contato da recepção com um paciente de uma fila de recuperação (F10). É um registro: não muda
 * depois de criado. Um contato recente tira o paciente das filas por alguns dias.
 */
export class RecoveryAction extends AggregateRoot<RecoveryActionId> {
    clinicId: ClinicId;
    patientId: PatientId;
    appointmentId: AppointmentId | null;
    queue: RecoveryQueue;
    status: RecoveryActionStatus;
    channel: RecoveryChannel;
    note: string | null;
    memberId: ClinicMemberId;

    constructor(props: AllEntityProps<RecoveryAction>) {
        super(props);
        this.clinicId = props.clinicId;
        this.patientId = props.patientId;
        this.appointmentId = props.appointmentId;
        this.queue = props.queue;
        this.status = props.status;
        this.channel = props.channel;
        this.note = props.note;
        this.memberId = props.memberId;
        this.validate();
    }

    static create(props: CreateRecoveryAction, now: Date = new Date()): RecoveryAction {
        const note = props.note?.trim() ?? '';

        return new RecoveryAction({
            id: RecoveryActionId.generate(),
            clinicId: props.clinicId,
            patientId: props.patientId,
            appointmentId: props.appointmentId,
            queue: props.queue,
            status: props.status,
            channel: props.channel,
            note: note.length > 0 ? note : null,
            memberId: props.memberId,
            createdAt: now,
            updatedAt: now,
        });
    }

    private validate(): void {
        if (this.note !== null && this.note.length > RECOVERY_NOTE_MAX_LENGTH) {
            throw new InvalidInputException(`A recovery note has at most ${RECOVERY_NOTE_MAX_LENGTH} characters.`);
        }
    }

    toJSON(): EntityJson<RecoveryAction> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            patientId: this.patientId.toJSON(),
            appointmentId: this.appointmentId?.toJSON() ?? null,
            queue: this.queue,
            status: this.status,
            channel: this.channel,
            note: this.note,
            memberId: this.memberId.toJSON(),
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

export class RecoveryActionId extends EntityId<'RecoveryActionId'> {
    static from(value: string): RecoveryActionId {
        return new RecoveryActionId(value);
    }

    static generate(): RecoveryActionId {
        return new RecoveryActionId();
    }
}
