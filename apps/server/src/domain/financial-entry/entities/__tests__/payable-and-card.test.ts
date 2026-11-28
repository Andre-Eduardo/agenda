import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';
import {
    AccountMovementCategory,
    AccountMovementDirection,
    CardFeeRule,
    CardReceivableStatus,
    FinancialEntry,
    FinancialEntryDirection,
    FinancialEntryExceptions,
    FinancialEntryOriginType,
    FinancialEntryStatus,
    FinancialSeriesKind,
} from '@domain/financial-entry/entities';

const clinicId = ClinicId.generate();
const memberId = ClinicMemberId.generate();
const accountId = FinancialAccountId.generate();

function expense(amountCents = 10_000, dueDate: Date | null = null): FinancialEntry {
    return FinancialEntry.open({
        clinicId,
        direction: FinancialEntryDirection.PAYABLE,
        originType: FinancialEntryOriginType.EXPENSE,
        description: 'Aluguel',
        amountCents,
        competencyDate: new Date('2026-11-01T12:00:00Z'),
        dueDate,
        createdByMemberId: memberId,
    });
}

describe('A payable entry', () => {
    it('is paid with money going out and settles when the paid amount reaches it', () => {
        const entry = expense();
        const [movement] = entry.receive(
            [{accountId, paymentMethod: PaymentMethod.PIX, amountCents: 10_000}],
            memberId
        );

        expect(movement.direction).toBe(AccountMovementDirection.OUT);
        expect(entry.receivedCents()).toBe(10_000);
        expect(entry.status()).toBe(FinancialEntryStatus.SETTLED);
    });

    it('refunds a payment with money coming back in', () => {
        const entry = expense();

        entry.receive([{accountId, paymentMethod: PaymentMethod.PIX, amountCents: 4_000}], memberId);

        const [refund] = entry.refundAll('Cobrança indevida', memberId);

        expect(refund.direction).toBe(AccountMovementDirection.IN);
        expect(entry.receivedCents()).toBe(0);
    });

    it('is overdue after the due date while open', () => {
        expect(expense(10_000, new Date('2026-11-10T12:00:00Z')).status(new Date('2026-11-20T12:00:00Z'))).toBe(
            FinancialEntryStatus.OVERDUE
        );
    });

    it('can be canceled only without movements', () => {
        const canceled = expense();

        canceled.cancel();
        expect(canceled.status()).toBe(FinancialEntryStatus.CANCELED);
        expect(() =>
            canceled.receive([{accountId, paymentMethod: PaymentMethod.PIX, amountCents: 100}], memberId)
        ).toThrowWithMessage(PreconditionException, FinancialEntryExceptions.canceled);

        const paid = expense();

        paid.receive([{accountId, paymentMethod: PaymentMethod.PIX, amountCents: 100}], memberId);
        expect(() => paid.cancel()).toThrowWithMessage(PreconditionException, FinancialEntryExceptions.cannot_cancel);
    });
});

describe('A series of entries', () => {
    const base = {
        clinicId,
        direction: FinancialEntryDirection.PAYABLE,
        originType: FinancialEntryOriginType.EXPENSE,
        description: 'Equipamento',
        competencyDate: new Date('2026-01-31T12:00:00Z'),
        dueDate: new Date('2026-01-31T12:00:00Z'),
        createdByMemberId: memberId,
    };

    it('splits installments with the leftover cents in the first and moves the due date monthly', () => {
        const entries = FinancialEntry.openSeries({
            ...base,
            amountCents: 10_000,
            kind: FinancialSeriesKind.INSTALLMENTS,
            count: 3,
        });

        expect(entries.map((entry) => entry.amountCents)).toEqual([3_334, 3_333, 3_333]);
        expect(entries.map((entry) => entry.dueDate?.toISOString().slice(0, 10))).toEqual([
            '2026-01-31',
            '2026-02-28',
            '2026-03-31',
        ]);
        expect(entries[1].description).toBe('Equipamento (2/3)');
        expect(new Set(entries.map((entry) => entry.seriesId)).size).toBe(1);
    });

    it('repeats the same amount every month', () => {
        const entries = FinancialEntry.openSeries({
            ...base,
            amountCents: 5_000,
            kind: FinancialSeriesKind.MONTHLY,
            count: 2,
        });

        expect(entries.map((entry) => entry.amountCents)).toEqual([5_000, 5_000]);
    });

    it('rejects an invalid count', () => {
        expect(() =>
            FinancialEntry.openSeries({...base, amountCents: 5_000, kind: FinancialSeriesKind.MONTHLY, count: 0})
        ).toThrowWithMessage(InvalidInputException, FinancialEntryExceptions.invalid_series);
    });
});

describe('A card fee rule', () => {
    const rule = CardFeeRule.create({
        clinicId,
        accountId,
        paymentMethod: PaymentMethod.CREDIT_CARD,
        installments: 3,
        feeBps: 450,
        settlementDays: 30,
    });

    function cardPayment(amountCents: number) {
        const entry = FinancialEntry.open({
            clinicId,
            direction: FinancialEntryDirection.RECEIVABLE,
            originType: FinancialEntryOriginType.OTHER_INCOME,
            description: 'Consulta',
            amountCents,
            competencyDate: new Date(),
            createdByMemberId: memberId,
        });
        const [movement] = entry.receive(
            [{accountId, paymentMethod: PaymentMethod.CREDIT_CARD, amountCents}],
            memberId,
            {movedAt: new Date('2026-11-01T12:00:00Z')}
        );

        return {entry, movement};
    }

    it('takes the fee out of the card account without touching the entry, split into installments', () => {
        const {entry, movement} = cardPayment(30_001);
        const {fee, receivables} = rule.apply(movement, 3);

        expect(fee).toMatchObject({
            category: AccountMovementCategory.FEE,
            direction: AccountMovementDirection.OUT,
            amountCents: 1_350,
            entryId: null,
        });
        expect(entry.receivedCents()).toBe(30_001);
        expect(receivables.map((receivable) => receivable.grossCents)).toEqual([10_001, 10_000, 10_000]);
        expect(receivables.map((receivable) => receivable.netCents)).toEqual([9_551, 9_550, 9_550]);
        expect(receivables.map((receivable) => receivable.expectedAt.toISOString().slice(0, 10))).toEqual([
            '2026-12-01',
            '2026-12-31',
            '2027-01-30',
        ]);
    });

    it('settles a receivable as a transfer from the card account into the bank', () => {
        const {movement} = cardPayment(10_000);
        const [receivable] = rule.apply(movement, 1).receivables;
        const bank = FinancialAccountId.generate();
        const [out, transferIn] = receivable.settle(bank, memberId);

        expect(receivable.status).toBe(CardReceivableStatus.SETTLED);
        expect(out).toMatchObject({direction: AccountMovementDirection.OUT, amountCents: 9_550});
        expect(out.accountId).toEqual(accountId);
        expect(transferIn.accountId).toEqual(bank);
        expect(() => receivable.settle(bank, memberId)).toThrow(PreconditionException);
    });

    it('rejects installments on debit', () => {
        expect(() =>
            CardFeeRule.create({
                clinicId,
                accountId,
                paymentMethod: PaymentMethod.DEBIT_CARD,
                installments: 2,
                feeBps: 100,
                settlementDays: 1,
            })
        ).toThrow(InvalidInputException);
    });
});
