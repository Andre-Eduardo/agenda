import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {PreconditionException} from '@domain/@shared/exceptions';
import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';
import type {ProcedureId} from '@domain/procedure/procedure.entity';
import type {WaitlistEntryId} from '@domain/waitlist/entities/waitlist-entry.entity';

export enum WaitlistOfferOutcome {
    PENDING = 'PENDING',
    ACCEPTED = 'ACCEPTED',
    DECLINED = 'DECLINED',
    /** Outro paciente ficou com o horário. */
    EXPIRED = 'EXPIRED',
}

export enum WaitlistOfferChannel {
    WHATSAPP = 'WHATSAPP',
    SMS = 'SMS',
    EMAIL = 'EMAIL',
}

/** Horário liberado oferecido a quem está na lista. */
export type WaitlistSlot = {
    memberId: ClinicMemberId;
    startAt: Date;
    endAt: Date;
    procedureId: ProcedureId | null;
    /** Consulta cancelada que liberou o horário. */
    sourceAppointmentId: AppointmentId | null;
};

export type CreateWaitlistOffer = {
    clinicId: ClinicId;
    entryId: WaitlistEntryId;
    patientId: PatientId;
    slot: WaitlistSlot;
    channel: WaitlistOfferChannel;
    providerMessageId: string | null;
    sentByMemberId: ClinicMemberId;
};

/** Oferta de um horário liberado a um paciente da lista de espera (F09). */
export class WaitlistOffer extends AggregateRoot<WaitlistOfferId> {
    clinicId: ClinicId;
    entryId: WaitlistEntryId;
    patientId: PatientId;
    memberId: ClinicMemberId;
    slotStart: Date;
    slotEnd: Date;
    procedureId: ProcedureId | null;
    sourceAppointmentId: AppointmentId | null;
    channel: WaitlistOfferChannel;
    providerMessageId: string | null;
    sentAt: Date;
    sentByMemberId: ClinicMemberId;
    outcome: WaitlistOfferOutcome;
    resolvedAt: Date | null;
    /** Consulta criada quando a oferta é aceita. */
    appointmentId: AppointmentId | null;

    constructor(props: AllEntityProps<WaitlistOffer>) {
        super(props);
        this.clinicId = props.clinicId;
        this.entryId = props.entryId;
        this.patientId = props.patientId;
        this.memberId = props.memberId;
        this.slotStart = props.slotStart;
        this.slotEnd = props.slotEnd;
        this.procedureId = props.procedureId;
        this.sourceAppointmentId = props.sourceAppointmentId;
        this.channel = props.channel;
        this.providerMessageId = props.providerMessageId;
        this.sentAt = props.sentAt;
        this.sentByMemberId = props.sentByMemberId;
        this.outcome = props.outcome;
        this.resolvedAt = props.resolvedAt;
        this.appointmentId = props.appointmentId;
    }

    static create(props: CreateWaitlistOffer, now: Date = new Date()): WaitlistOffer {
        return new WaitlistOffer({
            id: WaitlistOfferId.generate(),
            clinicId: props.clinicId,
            entryId: props.entryId,
            patientId: props.patientId,
            memberId: props.slot.memberId,
            slotStart: props.slot.startAt,
            slotEnd: props.slot.endAt,
            procedureId: props.slot.procedureId,
            sourceAppointmentId: props.slot.sourceAppointmentId,
            channel: props.channel,
            providerMessageId: props.providerMessageId,
            sentAt: now,
            sentByMemberId: props.sentByMemberId,
            outcome: WaitlistOfferOutcome.PENDING,
            resolvedAt: null,
            appointmentId: null,
            createdAt: now,
            updatedAt: now,
        });
    }

    isPending(): boolean {
        return this.outcome === WaitlistOfferOutcome.PENDING;
    }

    accept(appointmentId: AppointmentId, now: Date = new Date()): void {
        this.resolve(WaitlistOfferOutcome.ACCEPTED, now);
        this.appointmentId = appointmentId;
    }

    decline(now: Date = new Date()): void {
        this.resolve(WaitlistOfferOutcome.DECLINED, now);
    }

    expire(now: Date = new Date()): void {
        if (!this.isPending()) return;

        this.resolve(WaitlistOfferOutcome.EXPIRED, now);
    }

    private resolve(outcome: WaitlistOfferOutcome, now: Date): void {
        if (!this.isPending()) throw new PreconditionException('waitlist_offer.not_pending');

        this.outcome = outcome;
        this.resolvedAt = now;
        this.update(now);
    }

    toJSON(): EntityJson<WaitlistOffer> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            entryId: this.entryId.toJSON(),
            patientId: this.patientId.toJSON(),
            memberId: this.memberId.toJSON(),
            slotStart: this.slotStart.toJSON(),
            slotEnd: this.slotEnd.toJSON(),
            procedureId: this.procedureId?.toJSON() ?? null,
            sourceAppointmentId: this.sourceAppointmentId?.toJSON() ?? null,
            channel: this.channel,
            providerMessageId: this.providerMessageId,
            sentAt: this.sentAt.toJSON(),
            sentByMemberId: this.sentByMemberId.toJSON(),
            outcome: this.outcome,
            resolvedAt: this.resolvedAt?.toJSON() ?? null,
            appointmentId: this.appointmentId?.toJSON() ?? null,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

export class WaitlistOfferId extends EntityId<'WaitlistOfferId'> {
    static from(value: string): WaitlistOfferId {
        return new WaitlistOfferId(value);
    }

    static generate(): WaitlistOfferId {
        return new WaitlistOfferId();
    }
}
