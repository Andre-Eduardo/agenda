import {mock} from 'jest-mock-extended';
import type {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {RecoveryService} from '@application/recovery/services';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException} from '@domain/@shared/exceptions';
import {ReminderChannel} from '@domain/appointment-reminder/entities';
import type {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import type {NotificationProvider} from '@domain/notification/ports/notification-provider.port';
import {
    CommunicationPreferenceSource,
    PatientCommunicationPreferenceChange,
} from '@domain/patient-communication-preference/entities';
import type {PatientCommunicationPreferenceRepository} from '@domain/patient-communication-preference/patient-communication-preference.repository';
import {PatientId} from '@domain/patient/entities';
import type {PatientRepository} from '@domain/patient/patient.repository';
import {RecoveryAction, RecoveryActionStatus, RecoveryQueue} from '@domain/recovery/entities';
import type {RecoveryItem, RecoveryRepository} from '@domain/recovery/recovery.repository';
import {UserId} from '@domain/user/entities';

describe('RecoveryService', () => {
    const clinicId = ClinicId.generate();
    const actor: Actor = {
        userId: UserId.generate(),
        clinicId,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    };
    const patientId = PatientId.generate();
    const now = new Date('2030-03-12T15:00:00.000Z');
    const recovery = mock<RecoveryRepository>();
    const patients = mock<PatientRepository>();
    const appointments = mock<AppointmentRepository>();
    const preferences = mock<PatientCommunicationPreferenceRepository>();
    const scope = mock<AttendanceScope>();
    const whatsapp = mock<NotificationProvider>({channel: ReminderChannel.WHATSAPP});
    const service = new RecoveryService(recovery, patients, appointments, preferences, scope, [whatsapp]);

    const item: RecoveryItem = {
        queue: RecoveryQueue.NO_SHOW,
        patientId,
        patientName: 'Ana Souza',
        patientPhone: '11999990000',
        patientEmail: null,
        appointmentId: AppointmentId.generate(),
        attendedByMemberId: ClinicMemberId.generate(),
        referenceAt: new Date('2030-03-01T12:00:00.000Z'),
        procedureName: 'Consulta',
        valueCents: 15_000,
    };

    beforeEach(() => {
        jest.resetAllMocks();
        Object.assign(whatsapp, {channel: ReminderChannel.WHATSAPP});
        recovery.findItem.mockResolvedValue(item);
        preferences.findHistory.mockResolvedValue([]);
        whatsapp.send.mockResolvedValue({success: true, providerId: 'msg-1'});
    });

    const send = () => service.sendMessage(actor, patientId, {queue: RecoveryQueue.NO_SHOW, channel: 'WHATSAPP'}, now);

    it('sends the ready-made message with the opt-out footer and records the contact', async () => {
        const result = await send();

        expect(scope.assertCanOperate).toHaveBeenCalledWith(actor, item.attendedByMemberId);
        expect(whatsapp.send).toHaveBeenCalledWith(
            expect.objectContaining({to: '11999990000', message: expect.stringMatching(/^Olá, Ana!.*SAIR\.$/s)})
        );
        expect(recovery.saveAction).toHaveBeenCalledWith(expect.any(RecoveryAction));
        expect(result).toMatchObject({status: RecoveryActionStatus.CONTACTED, channel: 'WHATSAPP'});
    });

    it('refuses a patient who is not in the queue', async () => {
        recovery.findItem.mockResolvedValue(null);

        await expect(send()).rejects.toThrowWithMessage(PreconditionException, 'recovery.not_in_queue');
    });

    it('respects the patient opt-out of the channel', async () => {
        preferences.findHistory.mockResolvedValue([
            PatientCommunicationPreferenceChange.record({
                clinicId,
                patientId,
                channel: ReminderChannel.WHATSAPP,
                optedOut: true,
                source: CommunicationPreferenceSource.WHATSAPP_REPLY,
                occurredAt: new Date('2030-03-01T12:00:00.000Z'),
            }),
        ]);

        await expect(send()).rejects.toThrowWithMessage(PreconditionException, 'recovery.opted_out');
        expect(whatsapp.send).not.toHaveBeenCalled();
    });

    it('needs a phone number for WhatsApp', async () => {
        recovery.findItem.mockResolvedValue({...item, patientPhone: null});

        await expect(send()).rejects.toThrowWithMessage(PreconditionException, 'recovery.no_contact');
    });

    it('records nothing when the provider fails', async () => {
        whatsapp.send.mockResolvedValue({success: false, error: 'down'});

        await expect(send()).rejects.toThrowWithMessage(PreconditionException, 'recovery.send_failed');
        expect(recovery.saveAction).not.toHaveBeenCalled();
    });

    it('lists nothing for a member without agendas', async () => {
        scope.operableAgendas.mockResolvedValue([]);

        await expect(service.list(actor, {queue: RecoveryQueue.NO_SHOW, limit: 10}, now)).resolves.toMatchObject({
            total: 0,
            items: [],
        });
        expect(recovery.list).not.toHaveBeenCalled();
    });
});
