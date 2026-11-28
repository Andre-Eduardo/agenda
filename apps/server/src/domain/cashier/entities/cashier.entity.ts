import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import {
    AccountMovement,
    AccountMovementCategory,
    AccountMovementDirection,
    LEDGER_PAYMENT_METHODS,
} from '@domain/financial-entry/entities';

export enum CashierStatus {
    OPEN = 'OPEN',
    /** Fechado pelo operador, aguardando conferência. */
    CLOSED = 'CLOSED',
    /** Conferido sem diferença. */
    RECONCILED = 'RECONCILED',
    /** Conferido com diferença entre o declarado e o sistema. */
    DIVERGENT = 'DIVERGENT',
}

export const CashierExceptions = {
    not_found: 'cashier.not_found',
    not_open: 'cashier.not_open',
    already_open: 'cashier.already_open',
    stale: 'cashier.stale',
    not_closed: 'cashier.not_closed',
    invalid_amount: 'cashier.invalid_amount',
    reason_required: 'cashier.reason_required',
    insufficient_cash: 'cashier.insufficient_cash',
    not_operator: 'cashier.not_operator',
    cash_account_required: 'cashier.cash_account_required',
    note_required: 'cashier.note_required',
    module_disabled: 'cashier.module_disabled',
    same_account: 'cashier.same_account',
} as const;

export type CashierClosingLine = {
    paymentMethod: PaymentMethod;
    expectedCents: number;
    declaredCents: number;
};

export type OpenCashier = {
    clinicId: ClinicId;
    operatorMemberId: ClinicMemberId;
    cashAccountId: FinancialAccountId;
    openingFloatCents: number;
    businessDate: string;
};

/** Total esperado por forma de pagamento, a partir dos movimentos do caixa. */
export function expectedByMethod(movements: readonly AccountMovement[]): Map<PaymentMethod, number> {
    const totals = new Map<PaymentMethod, number>(LEDGER_PAYMENT_METHODS.map((method) => [method, 0]));

    for (const movement of movements) {
        totals.set(movement.paymentMethod, (totals.get(movement.paymentMethod) ?? 0) + movement.signedCents());
    }

    return totals;
}

/**
 * Turno de caixa de um membro: abre com troco, recebe reforços e sangrias, fecha declarando
 * o valor por forma de pagamento e é conferido por quem tem permissão. Os movimentos de
 * dinheiro ficam na conta de caixa (CASH_DRAWER); Pix e cartão caem nas contas deles, mas
 * apontam para o caixa para a conferência. Ver docs/financial-ledger.md.
 */
export class Cashier extends AggregateRoot<CashierId> {
    clinicId: ClinicId;
    operatorMemberId: ClinicMemberId;
    cashAccountId: FinancialAccountId;
    status: CashierStatus;
    businessDate: string;
    openingFloatCents: number;
    openedAt: Date;
    closedAt: Date | null;
    closedByMemberId: ClinicMemberId | null;
    closingNote: string | null;
    reconciledAt: Date | null;
    reconciledByMemberId: ClinicMemberId | null;
    reconciliationNote: string | null;
    closingLines: CashierClosingLine[];
    private pendingMovements: AccountMovement[] = [];

    constructor(props: AllEntityProps<Cashier>) {
        super(props);
        this.clinicId = props.clinicId;
        this.operatorMemberId = props.operatorMemberId;
        this.cashAccountId = props.cashAccountId;
        this.status = props.status;
        this.businessDate = props.businessDate;
        this.openingFloatCents = props.openingFloatCents;
        this.openedAt = props.openedAt;
        this.closedAt = props.closedAt;
        this.closedByMemberId = props.closedByMemberId;
        this.closingNote = props.closingNote;
        this.reconciledAt = props.reconciledAt;
        this.reconciledByMemberId = props.reconciledByMemberId;
        this.reconciliationNote = props.reconciliationNote;
        this.closingLines = [...props.closingLines];
    }

    static open(props: OpenCashier, now = new Date()): Cashier {
        assertCents(props.openingFloatCents, true);

        const cashier = new Cashier({
            id: CashierId.generate(),
            clinicId: props.clinicId,
            operatorMemberId: props.operatorMemberId,
            cashAccountId: props.cashAccountId,
            status: CashierStatus.OPEN,
            businessDate: props.businessDate,
            openingFloatCents: props.openingFloatCents,
            openedAt: now,
            closedAt: null,
            closedByMemberId: null,
            closingNote: null,
            reconciledAt: null,
            reconciledByMemberId: null,
            reconciliationNote: null,
            closingLines: [],
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });

        if (props.openingFloatCents > 0) {
            cashier.pendingMovements.push(
                cashier.cashMovement(
                    AccountMovementDirection.IN,
                    AccountMovementCategory.OPENING_FLOAT,
                    props.openingFloatCents,
                    'Troco inicial',
                    props.operatorMemberId,
                    now
                )
            );
        }

        return cashier;
    }

    isOpen(): boolean {
        return this.status === CashierStatus.OPEN;
    }

    /** Reforço: dinheiro colocado no caixa durante o turno. */
    reinforce(amountCents: number, reason: string, memberId: ClinicMemberId, now = new Date()): AccountMovement {
        this.assertOpen();
        assertCents(amountCents, false);

        const movement = this.cashMovement(
            AccountMovementDirection.IN,
            AccountMovementCategory.REINFORCEMENT,
            amountCents,
            requireReason(reason),
            memberId,
            now
        );

        this.pendingMovements.push(movement);
        this.update();

        return movement;
    }

    /**
     * Sangria: tira dinheiro do caixa. Com uma conta de destino (ex.: banco), o valor entra lá
     * como transferência; sem destino, só sai do caixa (cofre, pagamento em espécie).
     */
    withdraw(
        amountCents: number,
        reason: string,
        memberId: ClinicMemberId,
        availableCashCents: number,
        destinationAccountId: FinancialAccountId | null,
        now = new Date()
    ): AccountMovement[] {
        this.assertOpen();
        assertCents(amountCents, false);

        if (amountCents > availableCashCents) {
            throw new PreconditionException(CashierExceptions.insufficient_cash);
        }

        if (destinationAccountId?.equals(this.cashAccountId) === true) {
            throw new InvalidInputException(CashierExceptions.same_account);
        }

        const text = requireReason(reason);
        const movements = [
            this.cashMovement(
                AccountMovementDirection.OUT,
                AccountMovementCategory.WITHDRAWAL,
                amountCents,
                text,
                memberId,
                now
            ),
        ];

        if (destinationAccountId !== null) {
            movements.push(
                AccountMovement.create({
                    clinicId: this.clinicId,
                    entryId: null,
                    // A entrada no destino não conta no caixa: o dinheiro já saiu dele.
                    cashierId: null,
                    accountId: destinationAccountId,
                    direction: AccountMovementDirection.IN,
                    category: AccountMovementCategory.TRANSFER,
                    paymentMethod: PaymentMethod.CASH,
                    amountCents,
                    movedAt: now,
                    reason: text,
                    reversesMovementId: null,
                    responsibleMemberId: memberId,
                })
            );
        }

        this.pendingMovements.push(...movements);
        this.update();

        return movements;
    }

    /** Fecha o turno com o valor contado por forma; a diferença fica para a conferência. */
    close(
        declared: ReadonlyMap<PaymentMethod, number>,
        expected: ReadonlyMap<PaymentMethod, number>,
        memberId: ClinicMemberId,
        note: string | null,
        now = new Date()
    ): void {
        this.assertOpen();

        const methods = new Set<PaymentMethod>([...LEDGER_PAYMENT_METHODS, ...declared.keys()]);

        this.closingLines = [...methods]
            .filter((method) => LEDGER_PAYMENT_METHODS.includes(method))
            .map((paymentMethod) => {
                const declaredCents = declared.get(paymentMethod) ?? 0;

                assertCents(declaredCents, true);

                return {paymentMethod, expectedCents: expected.get(paymentMethod) ?? 0, declaredCents};
            });
        this.status = CashierStatus.CLOSED;
        this.closedAt = now;
        this.closedByMemberId = memberId;
        this.closingNote = note?.trim() || null;
        this.update();
    }

    /** Diferença total (declarado − esperado); positiva é sobra, negativa é falta. */
    differenceCents(): number {
        return this.closingLines.reduce((sum, line) => sum + line.declaredCents - line.expectedCents, 0);
    }

    hasDivergence(): boolean {
        return this.closingLines.some((line) => line.declaredCents !== line.expectedCents);
    }

    /** Conferência: sem diferença vira conferido; com diferença, divergência com justificativa. */
    reconcile(memberId: ClinicMemberId, note: string | null, now = new Date()): void {
        if (this.status !== CashierStatus.CLOSED) {
            throw new PreconditionException(CashierExceptions.not_closed);
        }

        const text = note?.trim() || null;

        if (this.hasDivergence() && text === null) {
            throw new InvalidInputException(CashierExceptions.note_required);
        }

        this.status = this.hasDivergence() ? CashierStatus.DIVERGENT : CashierStatus.RECONCILED;
        this.reconciledAt = now;
        this.reconciledByMemberId = memberId;
        this.reconciliationNote = text;
        this.update();
    }

    takePendingMovements(): AccountMovement[] {
        const pending = this.pendingMovements;

        this.pendingMovements = [];

        return pending;
    }

    private assertOpen(): void {
        if (!this.isOpen()) {
            throw new PreconditionException(CashierExceptions.not_open);
        }
    }

    private cashMovement(
        direction: AccountMovementDirection,
        category: AccountMovementCategory,
        amountCents: number,
        reason: string,
        memberId: ClinicMemberId,
        now: Date
    ): AccountMovement {
        return AccountMovement.create({
            clinicId: this.clinicId,
            entryId: null,
            cashierId: this.id,
            accountId: this.cashAccountId,
            direction,
            category,
            paymentMethod: PaymentMethod.CASH,
            amountCents,
            movedAt: now,
            reason,
            reversesMovementId: null,
            responsibleMemberId: memberId,
        });
    }

    toJSON(): EntityJson<Cashier> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            operatorMemberId: this.operatorMemberId.toJSON(),
            cashAccountId: this.cashAccountId.toJSON(),
            status: this.status,
            businessDate: this.businessDate,
            openingFloatCents: this.openingFloatCents,
            openedAt: this.openedAt.toJSON(),
            closedAt: this.closedAt?.toJSON() ?? null,
            closedByMemberId: this.closedByMemberId?.toJSON() ?? null,
            closingNote: this.closingNote,
            reconciledAt: this.reconciledAt?.toJSON() ?? null,
            reconciledByMemberId: this.reconciledByMemberId?.toJSON() ?? null,
            reconciliationNote: this.reconciliationNote,
            closingLines: this.closingLines.map((line) => ({...line})),
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function assertCents(value: number, allowZero: boolean): void {
    if (!Number.isSafeInteger(value) || value < 0 || (!allowZero && value === 0)) {
        throw new InvalidInputException(CashierExceptions.invalid_amount);
    }
}

function requireReason(reason: string): string {
    const text = reason.trim();

    if (text.length === 0) {
        throw new InvalidInputException(CashierExceptions.reason_required);
    }

    return text;
}

export class CashierId extends EntityId<'CashierId'> {
    static from(value: string): CashierId {
        return new CashierId(value);
    }

    static generate(): CashierId {
        return new CashierId();
    }
}
