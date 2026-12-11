import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';
import type {
    WaitlistEntry,
    WaitlistEntryId,
    WaitlistOffer,
    WaitlistOfferId,
    WaitlistSlot,
    WaitlistStatus,
} from '@domain/waitlist/entities';

/** Agendas visíveis ao usuário. `null` = todas as agendas da clínica. */
export type WaitlistScope = readonly ClinicMemberId[] | null;

export type WaitlistEntryView = {
    entry: WaitlistEntry;
    patientName: string;
    patientPhone: string | null;
    patientEmail: string | null;
};

export type ListWaitlistFilter = {
    statuses: WaitlistStatus[];
    patientId?: PatientId;
    /** Entradas sem profissional definido aparecem para todos. */
    scope: WaitlistScope;
};

export interface WaitlistRepository {
    findEntry(clinicId: ClinicId, id: WaitlistEntryId): Promise<WaitlistEntryView | null>;
    listEntries(clinicId: ClinicId, filter: ListWaitlistFilter): Promise<WaitlistEntryView[]>;
    saveEntry(entry: WaitlistEntry): Promise<void>;

    findOffer(clinicId: ClinicId, id: WaitlistOfferId): Promise<WaitlistOffer | null>;
    /** Ofertas do mesmo horário (profissional + início), em qualquer situação. */
    offersForSlot(clinicId: ClinicId, memberId: ClinicMemberId, slotStart: Date): Promise<WaitlistOffer[]>;
    pendingOffersOfEntry(entryId: WaitlistEntryId): Promise<WaitlistOffer[]>;
    /** Ofertas enviadas a partir de `since` para cada paciente. */
    countOffersSince(patientIds: readonly PatientId[], since: Date): Promise<Map<string, number>>;
    saveOffer(offer: WaitlistOffer): Promise<void>;

    /**
     * Horários liberados por cancelamento entre `from` e `until`, ainda livres na agenda do
     * profissional e sem oferta aceita. Um por profissional e início.
     */
    openings(clinicId: ClinicId, scope: WaitlistScope, from: Date, until: Date): Promise<WaitlistSlot[]>;
}

export abstract class WaitlistRepository {}
