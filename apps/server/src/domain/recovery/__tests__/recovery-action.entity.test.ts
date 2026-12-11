import {InvalidInputException} from '@domain/@shared/exceptions';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {RecoveryAction, RecoveryActionStatus, RecoveryChannel, RecoveryQueue} from '@domain/recovery/entities';

describe('RecoveryAction', () => {
    const base = {
        clinicId: ClinicId.generate(),
        patientId: PatientId.generate(),
        appointmentId: null,
        queue: RecoveryQueue.NO_SHOW,
        status: RecoveryActionStatus.NO_ANSWER,
        channel: RecoveryChannel.PHONE,
        memberId: ClinicMemberId.generate(),
    };

    it('drops a blank note', () => {
        expect(RecoveryAction.create({...base, note: '   '}).note).toBeNull();
    });

    it('rejects a note longer than 500 characters', () => {
        expect(() => RecoveryAction.create({...base, note: 'x'.repeat(501)})).toThrow(InvalidInputException);
    });
});
