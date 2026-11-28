import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {Cashier, CashierExceptions, CashierStatus, expectedByMethod} from '@domain/cashier/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';
import {AccountMovementCategory, AccountMovementDirection} from '@domain/financial-entry/entities';

const operator = ClinicMemberId.generate();
const cashAccountId = FinancialAccountId.generate();

function openCashier(openingFloatCents = 10_000): Cashier {
    return Cashier.open({
        clinicId: ClinicId.generate(),
        operatorMemberId: operator,
        cashAccountId,
        openingFloatCents,
        businessDate: '2026-11-28',
    });
}

describe('A cashier shift', () => {
    it('opens with the opening float as a cash movement in the drawer', () => {
        const cashier = openCashier();
        const [movement] = cashier.takePendingMovements();

        expect(cashier.status).toBe(CashierStatus.OPEN);
        expect(movement).toMatchObject({
            category: AccountMovementCategory.OPENING_FLOAT,
            direction: AccountMovementDirection.IN,
            amountCents: 10_000,
            paymentMethod: PaymentMethod.CASH,
        });
        expect(movement.accountId).toEqual(cashAccountId);
        expect(movement.cashierId).toEqual(cashier.id);
    });

    it('opens without a movement when there is no float', () => {
        expect(openCashier(0).takePendingMovements()).toHaveLength(0);
    });

    it('rejects a negative float', () => {
        expect(() => openCashier(-1)).toThrowWithMessage(InvalidInputException, CashierExceptions.invalid_amount);
    });

    it('requires a reason for a reinforcement', () => {
        expect(() => openCashier().reinforce(500, '   ', operator)).toThrowWithMessage(
            InvalidInputException,
            CashierExceptions.reason_required
        );
    });

    it('withdraws to another account as a transfer that does not count in the drawer', () => {
        const cashier = openCashier();
        const bank = FinancialAccountId.generate();
        const [out, transfer] = cashier.withdraw(4_000, 'Depósito', operator, 10_000, bank);

        expect(out).toMatchObject({
            direction: AccountMovementDirection.OUT,
            category: AccountMovementCategory.WITHDRAWAL,
        });
        expect(transfer).toMatchObject({
            direction: AccountMovementDirection.IN,
            category: AccountMovementCategory.TRANSFER,
        });
        expect(transfer.accountId).toEqual(bank);
        expect(transfer.cashierId).toBeNull();
    });

    it('does not withdraw more than the cash in the drawer', () => {
        expect(() => openCashier().withdraw(10_001, 'Cofre', operator, 10_000, null)).toThrowWithMessage(
            PreconditionException,
            CashierExceptions.insufficient_cash
        );
    });

    it('does not withdraw into the drawer itself', () => {
        expect(() => openCashier().withdraw(100, 'Cofre', operator, 10_000, cashAccountId)).toThrowWithMessage(
            InvalidInputException,
            CashierExceptions.same_account
        );
    });

    it('sums the expected amount per method from its movements', () => {
        const cashier = openCashier();
        const opening = cashier.takePendingMovements();
        const out = cashier.withdraw(3_000, 'Cofre', operator, 10_000, null);
        const totals = expectedByMethod([...opening, ...out]);

        expect(totals.get(PaymentMethod.CASH)).toBe(7_000);
        expect(totals.get(PaymentMethod.PIX)).toBe(0);
    });

    it('closes and reconciles without difference', () => {
        const cashier = openCashier();
        const expected = new Map([[PaymentMethod.CASH, 10_000]]);

        cashier.close(new Map([[PaymentMethod.CASH, 10_000]]), expected, operator, null);

        expect(cashier.status).toBe(CashierStatus.CLOSED);
        expect(cashier.hasDivergence()).toBe(false);

        cashier.reconcile(operator, null);

        expect(cashier.status).toBe(CashierStatus.RECONCILED);
    });

    it('requires a note to reconcile a difference and becomes divergent', () => {
        const cashier = openCashier();

        cashier.close(new Map([[PaymentMethod.CASH, 9_500]]), new Map([[PaymentMethod.CASH, 10_000]]), operator, null);

        expect(cashier.differenceCents()).toBe(-500);
        expect(() => cashier.reconcile(operator, ' ')).toThrowWithMessage(
            InvalidInputException,
            CashierExceptions.note_required
        );

        cashier.reconcile(operator, 'Troco dado a mais');

        expect(cashier.status).toBe(CashierStatus.DIVERGENT);
    });

    it('does not take movements after closing', () => {
        const cashier = openCashier();

        cashier.close(new Map(), new Map(), operator, null);

        expect(() => cashier.reinforce(100, 'Troco', operator)).toThrowWithMessage(
            PreconditionException,
            CashierExceptions.not_open
        );
    });

    it('cannot be reconciled while open', () => {
        expect(() => openCashier().reconcile(operator, null)).toThrowWithMessage(
            PreconditionException,
            CashierExceptions.not_closed
        );
    });
});
