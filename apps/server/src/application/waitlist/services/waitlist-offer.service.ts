import {Injectable} from '@nestjs/common';
import {CreateAppointmentService} from '@application/appointment/services/create-appointment.service';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {WaitlistOfferDto} from '@application/waitlist/dtos';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {AppointmentId, AppointmentType} from '@domain/appointment/entities';
import type {WaitlistEntryId, WaitlistOffer, WaitlistOfferId} from '@domain/waitlist/entities';
import {WaitlistRepository} from '@domain/waitlist/waitlist.repository';

/**
 * Resposta do paciente à oferta, registrada pela recepção (F09). Aceitar cria a consulta pelo
 * fluxo normal (lock e checagem de conflito): se outro paciente já ocupou o horário, falha com
 * `appointment.member_conflict` e nada muda.
 */
@Injectable()
export class WaitlistOfferService {
    constructor(
        private readonly waitlist: WaitlistRepository,
        private readonly appointments: AppointmentRepository,
        private readonly createAppointment: CreateAppointmentService,
        private readonly scope: AttendanceScope
    ) {}

    @Transactional()
    async accept(actor: Actor, id: WaitlistOfferId, now: Date = new Date()): Promise<WaitlistOfferDto> {
        const offer = await this.requirePending(actor, id);
        const view = await this.waitlist.findEntry(actor.clinicId, offer.entryId);

        if (view === null || !view.entry.isWaiting()) throw new PreconditionException('waitlist.not_waiting');

        const source =
            offer.sourceAppointmentId === null ? null : await this.appointments.findById(offer.sourceAppointmentId);
        const appointment = await this.createAppointment.execute({
            actor,
            payload: {
                patientId: offer.patientId,
                attendedByMemberId: offer.memberId,
                startAt: offer.slotStart,
                endAt: offer.slotEnd,
                procedureId: offer.procedureId ?? undefined,
                type: source?.type ?? AppointmentType.FIRST_VISIT,
                note: 'Agendado pela lista de espera',
                confirmOutsideAvailability: true,
            },
        });

        offer.accept(AppointmentId.from(appointment.id), now);
        view.entry.book(now);
        await this.waitlist.saveOffer(offer);
        await this.waitlist.saveEntry(view.entry);

        // O horário foi ocupado: as outras ofertas dele expiram.
        for (const other of await this.waitlist.offersForSlot(actor.clinicId, offer.memberId, offer.slotStart)) {
            if (other.id.equals(offer.id) || !other.isPending()) continue;

            other.expire(now);
            await this.waitlist.saveOffer(other);
            await this.backToWaitingIfIdle(actor, other.entryId, now);
        }

        return new WaitlistOfferDto(offer);
    }

    async decline(actor: Actor, id: WaitlistOfferId, now: Date = new Date()): Promise<WaitlistOfferDto> {
        const offer = await this.requirePending(actor, id);

        offer.decline(now);
        await this.waitlist.saveOffer(offer);
        await this.backToWaitingIfIdle(actor, offer.entryId, now);

        return new WaitlistOfferDto(offer);
    }

    private async backToWaitingIfIdle(actor: Actor, entryId: WaitlistEntryId, now: Date): Promise<void> {
        if ((await this.waitlist.pendingOffersOfEntry(entryId)).length > 0) return;

        const view = await this.waitlist.findEntry(actor.clinicId, entryId);

        if (view === null) return;

        view.entry.backToWaiting(now);
        await this.waitlist.saveEntry(view.entry);
    }

    private async requirePending(actor: Actor, id: WaitlistOfferId): Promise<WaitlistOffer> {
        const offer = await this.waitlist.findOffer(actor.clinicId, id);

        if (offer === null) throw new ResourceNotFoundException('waitlist_offer.not_found', id.toString());

        await this.scope.assertCanOperate(actor, offer.memberId);

        if (!offer.isPending()) throw new PreconditionException('waitlist_offer.not_pending');

        return offer;
    }
}
