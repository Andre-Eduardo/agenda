import {Inject, Injectable} from '@nestjs/common';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {
    type CreateWaitlistEntryDto,
    type ListWaitlistDto,
    type SendWaitlistOffersDto,
    type UpdateWaitlistEntryDto,
    WaitlistCandidateDto,
    WaitlistEntryDto,
    WaitlistEntryListDto,
    WaitlistOfferDto,
    WaitlistOfferResultDto,
    WaitlistOfferResultListDto,
    WaitlistOfferSkipReason,
    WaitlistOpeningDto,
    WaitlistOpeningListDto,
} from '@application/waitlist/dtos';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {fromZonedParts, toEnum, toZonedParts} from '@domain/@shared/utils';
import {ReminderChannel} from '@domain/appointment-reminder/entities';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {
    NotificationPayload,
    NotificationProvider,
    NotificationResult,
} from '@domain/notification/ports/notification-provider.port';
import {optedOutChannels} from '@domain/patient-communication-preference/communication-preferences';
import {WHATSAPP_OPT_OUT_FOOTER} from '@domain/patient-communication-preference/opt-out-keywords';
import {PatientCommunicationPreferenceRepository} from '@domain/patient-communication-preference/patient-communication-preference.repository';
import {PatientRepository} from '@domain/patient/patient.repository';
import {
    WaitlistEntry,
    WaitlistEntryId,
    WaitlistOffer,
    WaitlistOfferChannel,
    type WaitlistSlot,
    WaitlistStatus,
} from '@domain/waitlist/entities';
import {MAX_OFFERS_PER_DAY, MIN_LEAD_HOURS, matchesSlot} from '@domain/waitlist/waitlist-matching';
import {waitlistOfferMessage} from '@domain/waitlist/waitlist-messages';
import {WaitlistRepository, type WaitlistEntryView} from '@domain/waitlist/waitlist.repository';
import {NOTIFICATION_PROVIDERS} from '@infrastructure/notification/notification-provider.token';

const HOUR_MS = 3_600_000;
/** Horários liberados até tantos dias à frente aparecem para a recepção. */
const OPENINGS_AHEAD_DAYS = 30;

/**
 * Lista de espera (F09), mediada pela recepção: a lista guarda as preferências, os horários
 * liberados por cancelamento aparecem com os candidatos compatíveis, a recepção oferece e
 * confirma quem aceitou (ver `AcceptWaitlistOfferService`).
 */
@Injectable()
export class WaitlistService {
    constructor(
        private readonly waitlist: WaitlistRepository,
        private readonly patients: PatientRepository,
        private readonly members: ClinicMemberRepository,
        private readonly preferences: PatientCommunicationPreferenceRepository,
        private readonly scope: AttendanceScope,
        @Inject(NOTIFICATION_PROVIDERS) private readonly providers: NotificationProvider[]
    ) {}

    async list(actor: Actor, {status, patientId}: ListWaitlistDto): Promise<WaitlistEntryListDto> {
        const agendas = await this.scope.operableAgendas(actor);
        const views = await this.waitlist.listEntries(actor.clinicId, {
            statuses:
                status === 'waiting' ? [WaitlistStatus.ACTIVE, WaitlistStatus.OFFERED] : Object.values(WaitlistStatus),
            patientId: patientId ?? undefined,
            scope: agendas,
        });

        return new WaitlistEntryListDto(views.map((view) => new WaitlistEntryDto(view)));
    }

    async create(actor: Actor, payload: CreateWaitlistEntryDto, now: Date = new Date()): Promise<WaitlistEntryDto> {
        const patient = await this.patients.findById(payload.patientId, actor.clinicId);

        if (patient === null) throw new ResourceNotFoundException('patient.not_found', payload.patientId.toString());

        const professionalMemberId = payload.professionalMemberId ?? null;

        await this.assertProfessional(actor, professionalMemberId);

        const entry = WaitlistEntry.create(
            {
                clinicId: actor.clinicId,
                patientId: payload.patientId,
                createdByMemberId: actor.clinicMemberId,
                professionalMemberId,
                procedureId: payload.procedureId ?? null,
                weekdays: payload.weekdays,
                periods: payload.periods,
                earliestDate: payload.earliestDate ?? null,
                note: payload.note ?? null,
            },
            now
        );

        await this.waitlist.saveEntry(entry);

        return new WaitlistEntryDto({
            entry,
            patientName: patient.name,
            patientPhone: patient.phone?.toString() ?? null,
            patientEmail: patient.email,
        });
    }

    async update(actor: Actor, id: WaitlistEntryId, payload: UpdateWaitlistEntryDto): Promise<WaitlistEntryDto> {
        const view = await this.requireEntry(actor, id);
        const professionalMemberId = payload.professionalMemberId ?? null;

        await this.assertProfessional(actor, professionalMemberId);
        view.entry.changePreferences({
            professionalMemberId,
            procedureId: payload.procedureId ?? null,
            weekdays: payload.weekdays,
            periods: payload.periods,
            earliestDate: payload.earliestDate ?? null,
            note: payload.note ?? null,
        });
        await this.waitlist.saveEntry(view.entry);

        return new WaitlistEntryDto(view);
    }

    async remove(actor: Actor, id: WaitlistEntryId): Promise<WaitlistEntryDto> {
        const view = await this.requireEntry(actor, id);

        view.entry.remove();
        await this.waitlist.saveEntry(view.entry);

        for (const offer of await this.waitlist.pendingOffersOfEntry(view.entry.id)) {
            offer.expire();
            await this.waitlist.saveOffer(offer);
        }

        return new WaitlistEntryDto(view);
    }

    /** Horários liberados com os candidatos compatíveis e as ofertas já feitas para cada um. */
    async openings(actor: Actor, now: Date = new Date()): Promise<WaitlistOpeningListDto> {
        const agendas = await this.scope.operableAgendas(actor);

        if (agendas !== null && agendas.length === 0) return new WaitlistOpeningListDto([]);

        const slots = await this.waitlist.openings(
            actor.clinicId,
            agendas,
            new Date(now.getTime() + MIN_LEAD_HOURS * HOUR_MS),
            new Date(now.getTime() + OPENINGS_AHEAD_DAYS * 24 * HOUR_MS)
        );

        if (slots.length === 0) return new WaitlistOpeningListDto([]);

        const views = await this.waitlist.listEntries(actor.clinicId, {
            statuses: [WaitlistStatus.ACTIVE, WaitlistStatus.OFFERED],
            scope: null,
        });
        const counts = await this.waitlist.countOffersSince(
            views.map((view) => view.entry.patientId),
            startOfLocalDay(now)
        );
        const names = await this.members.findDisplayNamesByIds(
            actor.clinicId,
            slots.map((slot) => slot.memberId)
        );
        const openings: WaitlistOpeningDto[] = [];

        for (const slot of slots) {
            const offers = await this.waitlist.offersForSlot(actor.clinicId, slot.memberId, slot.startAt);
            const candidates = views
                .filter((view) => matchesSlot(view.entry, slot))
                .map((view) => {
                    const offersToday = counts.get(view.entry.patientId.toString()) ?? 0;
                    const offer = offers.findLast((candidate) => candidate.entryId.equals(view.entry.id));

                    return new WaitlistCandidateDto({
                        entryId: view.entry.id.toString(),
                        patientId: view.entry.patientId.toString(),
                        patientName: view.patientName,
                        patientPhone: view.patientPhone,
                        offersToday,
                        limitReached: offersToday >= MAX_OFFERS_PER_DAY,
                        offer: offer === undefined ? null : new WaitlistOfferDto(offer),
                    });
                });

            if (candidates.length > 0)
                openings.push(new WaitlistOpeningDto(slot, names.get(slot.memberId.toString()) ?? null, candidates));
        }

        return new WaitlistOpeningListDto(openings);
    }

    /** Envia a oferta a cada entrada escolhida, pulando quem não pode receber (com o motivo). */
    async sendOffers(
        actor: Actor,
        payload: SendWaitlistOffersDto,
        now: Date = new Date()
    ): Promise<WaitlistOfferResultListDto> {
        const slot: WaitlistSlot = {
            memberId: payload.slot.memberId,
            startAt: payload.slot.startAt,
            endAt: payload.slot.endAt,
            procedureId: payload.slot.procedureId ?? null,
            sourceAppointmentId: payload.slot.sourceAppointmentId ?? null,
        };

        await this.scope.assertCanOperate(actor, slot.memberId);
        await this.assertStillOpen(actor, slot, now);

        const offers = await this.waitlist.offersForSlot(actor.clinicId, slot.memberId, slot.startAt);
        const results: WaitlistOfferResultDto[] = [];

        for (const entryId of new Set(payload.entryIds)) {
            const view = await this.waitlist.findEntry(actor.clinicId, WaitlistEntryId.from(entryId));

            if (view === null) throw new ResourceNotFoundException('waitlist.not_found', entryId);

            const skipped = await this.skipReason(actor, view, slot, offers, payload.channel, now);

            if (skipped !== null) {
                results.push(new WaitlistOfferResultDto(entryId, null, skipped));

                continue;
            }

            const result = await this.deliver(actor, view, slot, payload);

            if (!result.success) {
                results.push(new WaitlistOfferResultDto(entryId, null, WaitlistOfferSkipReason.SEND_FAILED));

                continue;
            }

            const offer = WaitlistOffer.create(
                {
                    clinicId: actor.clinicId,
                    entryId: view.entry.id,
                    patientId: view.entry.patientId,
                    slot,
                    channel: payload.channel,
                    providerMessageId: result.providerId ?? null,
                    sentByMemberId: actor.clinicMemberId,
                },
                now
            );

            view.entry.markOffered(now);
            await this.waitlist.saveOffer(offer);
            await this.waitlist.saveEntry(view.entry);
            results.push(new WaitlistOfferResultDto(entryId, new WaitlistOfferDto(offer), null));
        }

        return new WaitlistOfferResultListDto(results);
    }

    private async skipReason(
        actor: Actor,
        view: WaitlistEntryView,
        slot: WaitlistSlot,
        slotOffers: WaitlistOffer[],
        channel: WaitlistOfferChannel,
        now: Date
    ): Promise<WaitlistOfferSkipReason | null> {
        const {entry} = view;

        if (!entry.isWaiting()) return WaitlistOfferSkipReason.NOT_WAITING;

        if (!matchesSlot(entry, slot)) return WaitlistOfferSkipReason.NOT_MATCHING;

        if (slotOffers.some((offer) => offer.entryId.equals(entry.id) && offer.isPending())) {
            return WaitlistOfferSkipReason.ALREADY_OFFERED;
        }

        const counts = await this.waitlist.countOffersSince([entry.patientId], startOfLocalDay(now));

        if ((counts.get(entry.patientId.toString()) ?? 0) >= MAX_OFFERS_PER_DAY) {
            return WaitlistOfferSkipReason.DAILY_LIMIT;
        }

        const history = await this.preferences.findHistory(actor.clinicId, entry.patientId);

        if (optedOutChannels(history).has(toEnum(ReminderChannel, channel))) return WaitlistOfferSkipReason.OPTED_OUT;

        const to = channel === WaitlistOfferChannel.EMAIL ? view.patientEmail : view.patientPhone;

        return to === null || to.trim() === '' ? WaitlistOfferSkipReason.NO_CONTACT : null;
    }

    private deliver(
        actor: Actor,
        view: WaitlistEntryView,
        slot: WaitlistSlot,
        payload: SendWaitlistOffersDto
    ): Promise<NotificationResult> {
        const channel = toEnum(ReminderChannel, payload.channel);
        const provider = this.providers.find((candidate) => candidate.channel === channel);
        const to = channel === ReminderChannel.EMAIL ? view.patientEmail : view.patientPhone;

        if (provider === undefined || to === null) {
            return Promise.resolve({success: false, error: 'Channel unavailable'});
        }

        const text = payload.message ?? waitlistOfferMessage(view.patientName, slot.startAt);

        return this.send(provider, {
            clinicId: actor.clinicId,
            to,
            subject: 'Horário disponível',
            message: channel === ReminderChannel.WHATSAPP ? `${text}\n\n${WHATSAPP_OPT_OUT_FOOTER}` : text,
            metadata: {waitlistEntryId: view.entry.id.toString(), patientId: view.entry.patientId.toString()},
        });
    }

    private async assertStillOpen(actor: Actor, slot: WaitlistSlot, now: Date): Promise<void> {
        const open = await this.waitlist.openings(
            actor.clinicId,
            [slot.memberId],
            new Date(now.getTime() + MIN_LEAD_HOURS * HOUR_MS),
            new Date(slot.startAt.getTime() + 1)
        );

        if (!open.some((candidate) => candidate.startAt.getTime() === slot.startAt.getTime())) {
            throw new PreconditionException('waitlist.slot_unavailable');
        }
    }

    private async assertProfessional(actor: Actor, memberId: ClinicMemberId | null): Promise<void> {
        if (memberId === null) return;

        const member = await this.members.findById(memberId);

        if (member === null || !member.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException('clinic_member.not_found', memberId.toString());
        }

        await this.scope.assertCanOperate(actor, memberId);
    }

    private async requireEntry(actor: Actor, id: WaitlistEntryId): Promise<WaitlistEntryView> {
        const view = await this.waitlist.findEntry(actor.clinicId, id);

        if (view === null) throw new ResourceNotFoundException('waitlist.not_found', id.toString());

        if (view.entry.professionalMemberId !== null) {
            await this.scope.assertCanOperate(actor, view.entry.professionalMemberId);
        }

        return view;
    }

    /** Providers não deveriam lançar, mas um defeito vira falha de envio. */
    private async send(provider: NotificationProvider, payload: NotificationPayload): Promise<NotificationResult> {
        try {
            return await provider.send(payload);
        } catch (error) {
            return {success: false, error: error instanceof Error ? error.message : 'Provider failed to send'};
        }
    }
}

function startOfLocalDay(now: Date): Date {
    return fromZonedParts(toZonedParts(now).date, '00:00');
}
