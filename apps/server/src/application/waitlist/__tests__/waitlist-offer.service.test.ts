import {mock} from 'jest-mock-extended';
import type {CreateAppointmentService} from '@application/appointment/services/create-appointment.service';
import type {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {WaitlistOfferService} from '@application/waitlist/services';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException} from '@domain/@shared/exceptions';
import type {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {UserId} from '@domain/user/entities';
import {
    WaitlistEntry,
    WaitlistOffer,
    WaitlistOfferChannel,
    WaitlistOfferOutcome,
    WaitlistStatus,
} from '@domain/waitlist/entities';
import type {WaitlistEntryView, WaitlistRepository} from '@domain/waitlist/waitlist.repository';

jest.mock('@domain/@shared/repository', () => ({
    ...jest.requireActual('@domain/@shared/repository'),
    Transactional: () => () => undefined,
}));

describe('WaitlistOfferService', () => {
    const clinicId = ClinicId.generate();
    const actor: Actor = {
        userId: UserId.generate(),
        clinicId,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    };
    const memberId = ClinicMemberId.generate();
    const slot = {
        memberId,
        startAt: new Date('2030-03-14T17:30:00.000Z'),
        endAt: new Date('2030-03-14T18:00:00.000Z'),
        procedureId: null,
        sourceAppointmentId: null,
    };
    const waitlist = mock<WaitlistRepository>();
    const appointments = mock<AppointmentRepository>();
    const createAppointment = mock<CreateAppointmentService>();
    const scope = mock<AttendanceScope>();
    const service = new WaitlistOfferService(waitlist, appointments, createAppointment, scope);

    function waiting(): WaitlistEntryView {
        const entry = WaitlistEntry.create({
            clinicId,
            patientId: PatientId.generate(),
            createdByMemberId: actor.clinicMemberId,
            professionalMemberId: null,
            procedureId: null,
            weekdays: [],
            periods: [],
            earliestDate: null,
            note: null,
        });

        entry.markOffered();

        return {entry, patientName: 'Ana', patientPhone: '11999990000', patientEmail: null};
    }

    function offerTo(view: WaitlistEntryView): WaitlistOffer {
        return WaitlistOffer.create({
            clinicId,
            entryId: view.entry.id,
            patientId: view.entry.patientId,
            slot,
            channel: WaitlistOfferChannel.WHATSAPP,
            providerMessageId: null,
            sentByMemberId: actor.clinicMemberId,
        });
    }

    beforeEach(() => jest.resetAllMocks());

    it('books the slot, marks the entry booked and expires the other offers of the slot', async () => {
        const winner = waiting();
        const other = waiting();
        const accepted = offerTo(winner);
        const rival = offerTo(other);
        const appointmentId = AppointmentId.generate();

        waitlist.findOffer.mockResolvedValue(accepted);
        waitlist.findEntry.mockImplementation((_clinic, id) =>
            Promise.resolve([winner, other].find((view) => view.entry.id.equals(id)) ?? null)
        );
        waitlist.offersForSlot.mockResolvedValue([accepted, rival]);
        waitlist.pendingOffersOfEntry.mockResolvedValue([]);
        createAppointment.execute.mockResolvedValue({id: appointmentId.toString()} as never);

        const result = await service.accept(actor, accepted.id);

        expect(createAppointment.execute).toHaveBeenCalledWith(
            expect.objectContaining({
                payload: expect.objectContaining({patientId: winner.entry.patientId, startAt: slot.startAt}),
            })
        );
        expect(result).toMatchObject({outcome: WaitlistOfferOutcome.ACCEPTED, appointmentId: appointmentId.toString()});
        expect(winner.entry.status).toBe(WaitlistStatus.BOOKED);
        expect(rival.outcome).toBe(WaitlistOfferOutcome.EXPIRED);
        expect(other.entry.status).toBe(WaitlistStatus.ACTIVE);
    });

    it('changes nothing when the slot was taken in the meantime', async () => {
        const view = waiting();
        const offer = offerTo(view);

        waitlist.findOffer.mockResolvedValue(offer);
        waitlist.findEntry.mockResolvedValue(view);
        createAppointment.execute.mockRejectedValue(new PreconditionException('appointment.member_conflict'));

        await expect(service.accept(actor, offer.id)).rejects.toThrowWithMessage(
            PreconditionException,
            'appointment.member_conflict'
        );
        expect(waitlist.saveOffer).not.toHaveBeenCalled();
        expect(offer.isPending()).toBe(true);
    });

    it('puts the entry back to waiting when the patient declines', async () => {
        const view = waiting();
        const offer = offerTo(view);

        waitlist.findOffer.mockResolvedValue(offer);
        waitlist.findEntry.mockResolvedValue(view);
        waitlist.pendingOffersOfEntry.mockResolvedValue([]);

        await expect(service.decline(actor, offer.id)).resolves.toMatchObject({outcome: WaitlistOfferOutcome.DECLINED});
        expect(view.entry.status).toBe(WaitlistStatus.ACTIVE);
    });
});
