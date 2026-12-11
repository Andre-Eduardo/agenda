import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';
import type {ProcedureId} from '@domain/procedure/procedure.entity';

export enum WaitlistStatus {
    /** Esperando um horário. */
    ACTIVE = 'ACTIVE',
    /** Recebeu uma oferta e a recepção aguarda a resposta. */
    OFFERED = 'OFFERED',
    /** Conseguiu um horário pela lista. */
    BOOKED = 'BOOKED',
    REMOVED = 'REMOVED',
}

export enum DayPeriod {
    /** Antes do meio-dia. */
    MORNING = 'MORNING',
    /** Do meio-dia às 18h. */
    AFTERNOON = 'AFTERNOON',
    /** A partir das 18h. */
    EVENING = 'EVENING',
}

export const WAITLIST_NOTE_MAX_LENGTH = 500;

export type WaitlistPreferences = {
    /** Profissional desejado; null = qualquer um. */
    professionalMemberId: ClinicMemberId | null;
    procedureId: ProcedureId | null;
    /** Dias da semana aceitos, 0 (domingo) a 6; vazio = qualquer dia. */
    weekdays: number[];
    /** Períodos aceitos; vazio = qualquer período. */
    periods: DayPeriod[];
    /** Não oferecer antes deste dia (`YYYY-MM-DD`, dia local). */
    earliestDate: string | null;
    note: string | null;
};

export type CreateWaitlistEntry = WaitlistPreferences & {
    clinicId: ClinicId;
    patientId: PatientId;
    createdByMemberId: ClinicMemberId;
};

/**
 * Paciente esperando um horário (F09). Quando uma consulta compatível é cancelada, a recepção
 * oferece o horário; quem aceitar fica com ele e sai da lista (BOOKED).
 */
export class WaitlistEntry extends AggregateRoot<WaitlistEntryId> {
    clinicId: ClinicId;
    patientId: PatientId;
    professionalMemberId: ClinicMemberId | null;
    procedureId: ProcedureId | null;
    weekdays: number[];
    periods: DayPeriod[];
    earliestDate: string | null;
    note: string | null;
    status: WaitlistStatus;
    createdByMemberId: ClinicMemberId;

    constructor(props: AllEntityProps<WaitlistEntry>) {
        super(props);
        this.clinicId = props.clinicId;
        this.patientId = props.patientId;
        this.professionalMemberId = props.professionalMemberId;
        this.procedureId = props.procedureId;
        this.weekdays = props.weekdays;
        this.periods = props.periods;
        this.earliestDate = props.earliestDate;
        this.note = props.note;
        this.status = props.status;
        this.createdByMemberId = props.createdByMemberId;
        this.validate();
    }

    static create(props: CreateWaitlistEntry, now: Date = new Date()): WaitlistEntry {
        return new WaitlistEntry({
            id: WaitlistEntryId.generate(),
            clinicId: props.clinicId,
            patientId: props.patientId,
            createdByMemberId: props.createdByMemberId,
            ...normalizePreferences(props),
            status: WaitlistStatus.ACTIVE,
            createdAt: now,
            updatedAt: now,
        });
    }

    isWaiting(): boolean {
        return this.status === WaitlistStatus.ACTIVE || this.status === WaitlistStatus.OFFERED;
    }

    changePreferences(preferences: WaitlistPreferences, now: Date = new Date()): void {
        this.assertWaiting();
        Object.assign(this, normalizePreferences(preferences));
        this.validate();
        this.update(now);
    }

    markOffered(now: Date = new Date()): void {
        this.assertWaiting();
        this.status = WaitlistStatus.OFFERED;
        this.update(now);
    }

    /** Volta a esperar quando nenhuma oferta segue pendente (recusou ou expirou). */
    backToWaiting(now: Date = new Date()): void {
        if (this.status !== WaitlistStatus.OFFERED) return;

        this.status = WaitlistStatus.ACTIVE;
        this.update(now);
    }

    book(now: Date = new Date()): void {
        this.assertWaiting();
        this.status = WaitlistStatus.BOOKED;
        this.update(now);
    }

    remove(now: Date = new Date()): void {
        if (this.status === WaitlistStatus.REMOVED) return;

        this.status = WaitlistStatus.REMOVED;
        this.update(now);
    }

    private assertWaiting(): void {
        if (!this.isWaiting()) throw new PreconditionException('waitlist.not_waiting');
    }

    private validate(): void {
        if (this.weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
            throw new InvalidInputException('Weekdays go from 0 (Sunday) to 6 (Saturday).');
        }

        if (this.earliestDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(this.earliestDate)) {
            throw new InvalidInputException('The earliest date must be a YYYY-MM-DD date.');
        }

        if (this.note !== null && this.note.length > WAITLIST_NOTE_MAX_LENGTH) {
            throw new InvalidInputException(`A waitlist note has at most ${WAITLIST_NOTE_MAX_LENGTH} characters.`);
        }
    }

    toJSON(): EntityJson<WaitlistEntry> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            patientId: this.patientId.toJSON(),
            professionalMemberId: this.professionalMemberId?.toJSON() ?? null,
            procedureId: this.procedureId?.toJSON() ?? null,
            weekdays: [...this.weekdays],
            periods: [...this.periods],
            earliestDate: this.earliestDate,
            note: this.note,
            status: this.status,
            createdByMemberId: this.createdByMemberId.toJSON(),
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function normalizePreferences(preferences: WaitlistPreferences): WaitlistPreferences {
    const note = preferences.note?.trim() ?? '';

    return {
        professionalMemberId: preferences.professionalMemberId,
        procedureId: preferences.procedureId,
        weekdays: [...new Set(preferences.weekdays)].toSorted((a, b) => a - b),
        periods: [...new Set(preferences.periods)],
        earliestDate: preferences.earliestDate,
        note: note.length > 0 ? note : null,
    };
}

export class WaitlistEntryId extends EntityId<'WaitlistEntryId'> {
    static from(value: string): WaitlistEntryId {
        return new WaitlistEntryId(value);
    }

    static generate(): WaitlistEntryId {
        return new WaitlistEntryId();
    }
}
