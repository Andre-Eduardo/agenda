import {PreconditionException} from '@domain/@shared/exceptions';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {ReceptionTask, ReceptionTaskKind, ReceptionTaskResolution} from '@domain/reception-task/entities';

describe('ReceptionTask', () => {
    const member = ClinicMemberId.generate();

    function task(kind = ReceptionTaskKind.SCHEDULE_RETURN, extra: Partial<{detail: string; note: string}> = {}) {
        return ReceptionTask.create({
            clinicId: ClinicId.generate(),
            patientId: PatientId.generate(),
            appointmentId: AppointmentId.generate(),
            attendedByMemberId: member,
            kind,
            createdByMemberId: member,
            ...extra,
        });
    }

    it('starts open', () => {
        const created = task();

        expect(created.isOpen()).toBe(true);
        expect(created.resolution).toBeNull();
    });

    it('completing twice keeps the first completion', () => {
        const created = task();
        const first = new Date('2027-01-01T10:00:00.000Z');

        created.complete(member, first);
        created.complete(ClinicMemberId.generate(), new Date('2027-01-02T10:00:00.000Z'));

        expect(created).toMatchObject({
            resolution: ReceptionTaskResolution.DONE,
            resolvedAt: first,
            resolvedByMemberId: member,
        });
    });

    it('records that the normal flow resolved the task, without a member', () => {
        const created = task(ReceptionTaskKind.COLLECT_PAYMENT);

        created.autoComplete();

        expect(created.resolution).toBe(ReceptionTaskResolution.AUTO_DONE);
        expect(created.resolvedByMemberId).toBeNull();
    });

    it('cannot complete a cancelled task nor cancel a done one', () => {
        const cancelled = task();

        cancelled.cancel(member);
        cancelled.cancel(member);
        expect(() => cancelled.complete(member)).toThrow(PreconditionException);

        const done = task();

        done.complete(member);
        expect(() => done.cancel(member)).toThrow(PreconditionException);
    });

    it('requires the referral target and the message text', () => {
        expect(() => task(ReceptionTaskKind.REFERRAL, {detail: '  '})).toThrow('referral');
        expect(() => task(ReceptionTaskKind.MESSAGE)).toThrow('message');
        expect(task(ReceptionTaskKind.REFERRAL, {detail: ' Ortopedia '}).detail).toBe('Ortopedia');
    });
});
