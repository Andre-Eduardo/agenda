import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';

export enum ReceptionTaskKind {
    SCHEDULE_RETURN = 'SCHEDULE_RETURN',
    COLLECT_PAYMENT = 'COLLECT_PAYMENT',
    REFERRAL = 'REFERRAL',
    MESSAGE = 'MESSAGE',
}

export enum ReceptionTaskResolution {
    /** Concluída por alguém da recepção. */
    DONE = 'DONE',
    /** Concluída pelo fluxo normal (pagamento quitado, retorno agendado). */
    AUTO_DONE = 'AUTO_DONE',
    CANCELLED = 'CANCELLED',
}

export const RECEPTION_TASK_CANCELLED = 'The reception task was cancelled.';
export const RECEPTION_TASK_DONE = 'The reception task is already done.';

export type CreateReceptionTask = {
    clinicId: ClinicId;
    patientId: PatientId;
    appointmentId: AppointmentId | null;
    attendedByMemberId: ClinicMemberId | null;
    kind: ReceptionTaskKind;
    detail?: string | null;
    note?: string | null;
    dueDate?: Date | null;
    amountCents?: number | null;
    createdByMemberId: ClinicMemberId;
};

/**
 * Pendência da recepção gerada pelo desfecho do atendimento (F05): agendar retorno, cobrar saldo,
 * providenciar encaminhamento ou dar um recado. Fica aberta até alguém concluir, cancelar ou o
 * fluxo normal resolver (AUTO_DONE). Concluir é idempotente.
 */
export class ReceptionTask extends AggregateRoot<ReceptionTaskId> {
    clinicId: ClinicId;
    patientId: PatientId;
    appointmentId: AppointmentId | null;
    attendedByMemberId: ClinicMemberId | null;
    kind: ReceptionTaskKind;
    detail: string | null;
    note: string | null;
    dueDate: Date | null;
    amountCents: number | null;
    createdByMemberId: ClinicMemberId;
    resolution: ReceptionTaskResolution | null;
    resolvedAt: Date | null;
    resolvedByMemberId: ClinicMemberId | null;

    constructor(props: AllEntityProps<ReceptionTask>) {
        super(props);
        this.clinicId = props.clinicId;
        this.patientId = props.patientId;
        this.appointmentId = props.appointmentId;
        this.attendedByMemberId = props.attendedByMemberId;
        this.kind = props.kind;
        this.detail = props.detail;
        this.note = props.note;
        this.dueDate = props.dueDate;
        this.amountCents = props.amountCents;
        this.createdByMemberId = props.createdByMemberId;
        this.resolution = props.resolution;
        this.resolvedAt = props.resolvedAt;
        this.resolvedByMemberId = props.resolvedByMemberId;
        this.validate();
    }

    static create(props: CreateReceptionTask, now: Date = new Date()): ReceptionTask {
        return new ReceptionTask({
            id: ReceptionTaskId.generate(),
            clinicId: props.clinicId,
            patientId: props.patientId,
            appointmentId: props.appointmentId,
            attendedByMemberId: props.attendedByMemberId,
            kind: props.kind,
            detail: normalize(props.detail),
            note: normalize(props.note),
            dueDate: props.dueDate ?? null,
            amountCents: props.amountCents ?? null,
            createdByMemberId: props.createdByMemberId,
            resolution: null,
            resolvedAt: null,
            resolvedByMemberId: null,
            createdAt: now,
            updatedAt: now,
        });
    }

    isOpen(): boolean {
        return this.resolution === null;
    }

    /** Concluir é idempotente: concluir de novo uma tarefa já concluída não muda nada. */
    complete(actorMemberId: ClinicMemberId, now: Date = new Date()): void {
        if (this.resolution === ReceptionTaskResolution.CANCELLED)
            throw new PreconditionException(RECEPTION_TASK_CANCELLED);

        if (!this.isOpen()) return;

        this.resolve(ReceptionTaskResolution.DONE, actorMemberId, now);
    }

    /** O fluxo normal resolveu a pendência (pagamento quitado, retorno agendado). */
    autoComplete(now: Date = new Date()): void {
        if (!this.isOpen()) return;

        this.resolve(ReceptionTaskResolution.AUTO_DONE, null, now);
    }

    cancel(actorMemberId: ClinicMemberId, now: Date = new Date()): void {
        if (this.resolution === ReceptionTaskResolution.CANCELLED) return;

        if (!this.isOpen()) throw new PreconditionException(RECEPTION_TASK_DONE);

        this.resolve(ReceptionTaskResolution.CANCELLED, actorMemberId, now);
    }

    private resolve(resolution: ReceptionTaskResolution, memberId: ClinicMemberId | null, now: Date): void {
        this.resolution = resolution;
        this.resolvedAt = now;
        this.resolvedByMemberId = memberId;
        this.update(now);
    }

    private validate(): void {
        if (this.amountCents !== null && (!Number.isInteger(this.amountCents) || this.amountCents <= 0)) {
            throw new InvalidInputException('A reception task amount must be a positive number of cents.');
        }

        if (this.kind === ReceptionTaskKind.REFERRAL && this.detail === null) {
            throw new InvalidInputException('A referral task needs to say where the patient is referred to.');
        }

        if (this.kind === ReceptionTaskKind.MESSAGE && this.note === null) {
            throw new InvalidInputException('A message task needs a message.');
        }
    }

    toJSON(): EntityJson<ReceptionTask> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            patientId: this.patientId.toJSON(),
            appointmentId: this.appointmentId?.toJSON() ?? null,
            attendedByMemberId: this.attendedByMemberId?.toJSON() ?? null,
            kind: this.kind,
            detail: this.detail,
            note: this.note,
            dueDate: this.dueDate?.toJSON() ?? null,
            amountCents: this.amountCents,
            createdByMemberId: this.createdByMemberId.toJSON(),
            resolution: this.resolution,
            resolvedAt: this.resolvedAt?.toJSON() ?? null,
            resolvedByMemberId: this.resolvedByMemberId?.toJSON() ?? null,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function normalize(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? '';

    return trimmed.length > 0 ? trimmed : null;
}

export class ReceptionTaskId extends EntityId<'ReceptionTaskId'> {
    static from(value: string): ReceptionTaskId {
        return new ReceptionTaskId(value);
    }

    static generate(): ReceptionTaskId {
        return new ReceptionTaskId();
    }
}
