import {PaymentMethod} from '@domain/appointment-payment/entities';
import {AttendanceOutcomeType, receptionTasksForOutcome} from '@domain/reception-task/attendance-outcome';
import {ReceptionTaskKind} from '@domain/reception-task/entities';

describe('receptionTasksForOutcome', () => {
    const now = new Date('2027-03-10T15:00:00.000Z');
    const paid = {pendingCents: 0, paymentMethod: null};

    it('creates nothing when the patient is released and there is nothing to collect', () => {
        expect(
            receptionTasksForOutcome(
                {type: AttendanceOutcomeType.RELEASE, returnInDays: null, referralTo: null, message: null},
                paid,
                now
            )
        ).toEqual([]);
        expect(receptionTasksForOutcome(null, paid, now)).toEqual([]);
    });

    it('asks to book the return within the chosen days, carrying the note', () => {
        expect(
            receptionTasksForOutcome(
                {type: AttendanceOutcomeType.RETURN, returnInDays: 30, referralTo: null, message: '  Trazer exames '},
                paid,
                now
            )
        ).toEqual([
            {
                kind: ReceptionTaskKind.SCHEDULE_RETURN,
                detail: null,
                note: 'Trazer exames',
                dueDate: new Date('2027-04-09T00:00:00.000Z'),
                amountCents: null,
            },
        ]);
    });

    it('asks to arrange the referral', () => {
        const [task] = receptionTasksForOutcome(
            {type: AttendanceOutcomeType.REFERRAL, returnInDays: null, referralTo: 'Cardiologia', message: null},
            paid,
            now
        );

        expect(task).toMatchObject({kind: ReceptionTaskKind.REFERRAL, detail: 'Cardiologia'});
    });

    it('asks to collect a pending balance paid out of pocket', () => {
        const tasks = receptionTasksForOutcome(
            {type: AttendanceOutcomeType.RETURN, returnInDays: 7, referralTo: null, message: 'Recado'},
            {pendingCents: 15000, paymentMethod: PaymentMethod.PIX},
            now
        );

        expect(tasks.map((task) => task.kind)).toEqual([
            ReceptionTaskKind.SCHEDULE_RETURN,
            ReceptionTaskKind.COLLECT_PAYMENT,
        ]);
        expect(tasks[1]).toMatchObject({amountCents: 15000, note: null});
    });

    it.each([PaymentMethod.PACKAGE, PaymentMethod.SUBSCRIPTION, PaymentMethod.INSURANCE])(
        'does not collect at the reception what %s covers',
        (paymentMethod) => {
            expect(receptionTasksForOutcome(null, {pendingCents: 9000, paymentMethod}, now)).toEqual([]);
        }
    );

    it('collects a priced visit with no payment registered yet', () => {
        expect(receptionTasksForOutcome(null, {pendingCents: 9000, paymentMethod: null}, now)).toEqual([
            {kind: ReceptionTaskKind.COLLECT_PAYMENT, detail: null, note: null, dueDate: null, amountCents: 9000},
        ]);
    });

    it('keeps a note with no other task as a message', () => {
        expect(
            receptionTasksForOutcome(
                {type: AttendanceOutcomeType.RELEASE, returnInDays: null, referralTo: null, message: 'Ligar amanhã'},
                paid,
                now
            )
        ).toEqual([
            {kind: ReceptionTaskKind.MESSAGE, detail: null, note: 'Ligar amanhã', dueDate: null, amountCents: null},
        ]);
    });
});
