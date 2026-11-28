import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import type {AppointmentPaymentId} from '@domain/appointment-payment/entities';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import type {CashierId} from '@domain/cashier/entities/cashier.entity';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import {
    AccountMovement,
    AccountMovementCategory,
    AccountMovementDirection,
    AccountMovementId,
} from '@domain/financial-entry/entities/account-movement.entity';
import type {FinancialCategoryId} from '@domain/financial-entry/entities/financial-category.entity';

export enum FinancialEntryDirection {
    RECEIVABLE = 'RECEIVABLE',
    PAYABLE = 'PAYABLE',
}

export enum FinancialEntryOriginType {
    APPOINTMENT = 'APPOINTMENT',
    /** Despesa lançada à mão (contas a pagar). */
    EXPENSE = 'EXPENSE',
    /** Venda de pacote de sessões. */
    PACKAGE_SALE = 'PACKAGE_SALE',
    /** Mensalidade de assinatura do paciente. */
    PATIENT_SUBSCRIPTION = 'PATIENT_SUBSCRIPTION',
    /** Repasse a profissional (fechamento mensal). */
    PAYOUT = 'PAYOUT',
    /** Guia de convênio paga pela operadora. */
    INSURANCE_CLAIM = 'INSURANCE_CLAIM',
    /** Receita lançada à mão. */
    OTHER_INCOME = 'OTHER_INCOME',
}

/** Situação derivada do lançamento. */
export enum FinancialEntryStatus {
    OPEN = 'OPEN',
    PARTIAL = 'PARTIAL',
    SETTLED = 'SETTLED',
    OVERDUE = 'OVERDUE',
    CANCELED = 'CANCELED',
}

export const FinancialEntryExceptions = {
    not_found: 'financial_entry.not_found',
    invalid_amount: 'financial_entry.invalid_amount',
    receipt_exceeds_remaining: 'financial_entry.receipt_exceeds_remaining',
    already_settled: 'financial_entry.already_settled',
    nothing_to_refund: 'financial_entry.nothing_to_refund',
    refund_reason_required: 'financial_entry.refund_reason_required',
    amount_below_received: 'financial_entry.amount_below_received',
    has_receipts: 'financial_entry.has_receipts',
    method_not_allowed: 'financial_entry.method_not_allowed',
    parts_required: 'financial_entry.parts_required',
    canceled: 'financial_entry.canceled',
    cannot_cancel: 'financial_entry.cannot_cancel',
    invalid_series: 'financial_entry.invalid_series',
    description_required: 'financial_entry.description_required',
    not_manual: 'financial_entry.not_manual',
    invalid_period: 'financial_entry.invalid_period',
} as const;

/** Origens lançadas à mão, que podem ser canceladas pela tela de contas. */
export const MANUAL_ORIGINS: readonly FinancialEntryOriginType[] = [
    FinancialEntryOriginType.EXPENSE,
    FinancialEntryOriginType.OTHER_INCOME,
];

export enum FinancialSeriesKind {
    /** O valor total é dividido em parcelas mensais. */
    INSTALLMENTS = 'INSTALLMENTS',
    /** O mesmo valor se repete todo mês. */
    MONTHLY = 'MONTHLY',
}

export type OpenEntry = {
    clinicId: ClinicId;
    direction: FinancialEntryDirection;
    originType: FinancialEntryOriginType;
    originId?: string | null;
    description: string;
    amountCents: number;
    competencyDate: Date;
    dueDate?: Date | null;
    categoryId?: FinancialCategoryId | null;
    counterparty?: string | null;
    notes?: string | null;
    createdByMemberId: ClinicMemberId;
};

export type OpenSeries = OpenEntry & {kind: FinancialSeriesKind; count: number};

/** Formas que movem dinheiro de verdade; as demais (convênio, pacote, assinatura, cortesia) não. */
export const LEDGER_PAYMENT_METHODS: readonly PaymentMethod[] = [
    PaymentMethod.CASH,
    PaymentMethod.PIX,
    PaymentMethod.CREDIT_CARD,
    PaymentMethod.DEBIT_CARD,
    PaymentMethod.BANK_TRANSFER,
];

export function isLedgerPaymentMethod(method: PaymentMethod): boolean {
    return LEDGER_PAYMENT_METHODS.includes(method);
}

export type ReceiptPart = {
    accountId: FinancialAccountId;
    paymentMethod: PaymentMethod;
    amountCents: number;
};

export type MovementOptions = {
    movedAt?: Date;
    /** Turno de caixa em que a baixa foi feita (módulo de caixa ligado). */
    cashierId?: CashierId | null;
};

export type OpenAppointmentReceivable = {
    clinicId: ClinicId;
    appointmentPaymentId: AppointmentPaymentId;
    amountCents: number;
    competencyDate: Date;
    createdByMemberId: ClinicMemberId;
};

/**
 * Obrigação a receber (ou a pagar). Agrega os movimentos que a liquidam:
 * recebido = entradas − saídas; está quitada quando o recebido alcança o valor.
 * Ver docs/financial-ledger.md.
 */
export class FinancialEntry extends AggregateRoot<FinancialEntryId> {
    clinicId: ClinicId;
    direction: FinancialEntryDirection;
    originType: FinancialEntryOriginType;
    appointmentPaymentId: AppointmentPaymentId | null;
    description: string;
    amountCents: number;
    competencyDate: Date;
    createdByMemberId: ClinicMemberId;
    /** Registro de origem (pacote, assinatura, repasse, guia), conforme originType. */
    originId: string | null;
    categoryId: FinancialCategoryId | null;
    counterparty: string | null;
    dueDate: Date | null;
    seriesId: string | null;
    seriesNumber: number | null;
    seriesCount: number | null;
    notes: string | null;
    canceledAt: Date | null;
    movements: AccountMovement[];
    /** Movimentos criados nesta instância e ainda não persistidos. */
    private pendingMovements: AccountMovement[] = [];

    constructor(props: AllEntityProps<FinancialEntry>) {
        super(props);
        this.clinicId = props.clinicId;
        this.direction = props.direction;
        this.originType = props.originType;
        this.appointmentPaymentId = props.appointmentPaymentId;
        this.description = props.description;
        this.amountCents = props.amountCents;
        this.competencyDate = props.competencyDate;
        this.createdByMemberId = props.createdByMemberId;
        this.originId = props.originId;
        this.categoryId = props.categoryId;
        this.counterparty = props.counterparty;
        this.dueDate = props.dueDate;
        this.seriesId = props.seriesId;
        this.seriesNumber = props.seriesNumber;
        this.seriesCount = props.seriesCount;
        this.notes = props.notes;
        this.canceledAt = props.canceledAt;
        this.movements = [...props.movements];
        assertCents(this.amountCents, true);
    }

    static openAppointmentReceivable(props: OpenAppointmentReceivable): FinancialEntry {
        const entry = FinancialEntry.open({
            clinicId: props.clinicId,
            direction: FinancialEntryDirection.RECEIVABLE,
            originType: FinancialEntryOriginType.APPOINTMENT,
            description: 'Atendimento',
            amountCents: props.amountCents,
            competencyDate: props.competencyDate,
            createdByMemberId: props.createdByMemberId,
        });

        entry.appointmentPaymentId = props.appointmentPaymentId;

        return entry;
    }

    /** Lançamento avulso a receber ou a pagar. */
    static open(props: OpenEntry): FinancialEntry {
        const now = new Date();
        const description = props.description.trim();

        if (description.length === 0) {
            throw new InvalidInputException(FinancialEntryExceptions.description_required);
        }

        return new FinancialEntry({
            id: FinancialEntryId.generate(),
            clinicId: props.clinicId,
            direction: props.direction,
            originType: props.originType,
            appointmentPaymentId: null,
            description,
            amountCents: props.amountCents,
            competencyDate: props.competencyDate,
            createdByMemberId: props.createdByMemberId,
            originId: props.originId ?? null,
            categoryId: props.categoryId ?? null,
            counterparty: props.counterparty?.trim() || null,
            dueDate: props.dueDate ?? null,
            seriesId: null,
            seriesNumber: null,
            seriesCount: null,
            notes: props.notes?.trim() || null,
            canceledAt: null,
            movements: [],
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    /**
     * Parcelas (o total dividido, centavos que sobram na primeira) ou recorrência mensal
     * (o mesmo valor todo mês). Vencimento e competência avançam um mês por lançamento.
     */
    static openSeries(props: OpenSeries): FinancialEntry[] {
        if (!Number.isInteger(props.count) || props.count < 1 || props.count > 120) {
            throw new InvalidInputException(FinancialEntryExceptions.invalid_series);
        }

        assertCents(props.amountCents, false);

        if (props.count === 1) return [FinancialEntry.open(props)];

        const seriesId = FinancialEntryId.generate().toString();
        const split = props.kind === FinancialSeriesKind.INSTALLMENTS;
        const base = split ? Math.floor(props.amountCents / props.count) : props.amountCents;
        const rest = split ? props.amountCents - base * props.count : 0;

        if (base === 0) {
            throw new InvalidInputException(FinancialEntryExceptions.invalid_series);
        }

        return Array.from({length: props.count}, (_, index) => {
            const entry = FinancialEntry.open({
                ...props,
                description: split ? `${props.description.trim()} (${index + 1}/${props.count})` : props.description,
                amountCents: base + (index === 0 ? rest : 0),
                competencyDate: addMonths(props.competencyDate, index),
                dueDate: props.dueDate ? addMonths(props.dueDate, index) : null,
            });

            entry.seriesId = seriesId;
            entry.seriesNumber = index + 1;
            entry.seriesCount = props.count;

            return entry;
        });
    }

    isCanceled(): boolean {
        return this.canceledAt !== null;
    }

    /** Situação para a tela de contas: vencida quando passou do vencimento sem quitar. */
    status(now = new Date()): FinancialEntryStatus {
        if (this.isCanceled()) return FinancialEntryStatus.CANCELED;

        if (this.isSettled()) return FinancialEntryStatus.SETTLED;

        if (this.dueDate !== null && this.dueDate.getTime() < startOfDay(now).getTime()) {
            return FinancialEntryStatus.OVERDUE;
        }

        return this.receivedCents() > 0 ? FinancialEntryStatus.PARTIAL : FinancialEntryStatus.OPEN;
    }

    /** Ajusta os dados de um lançamento ainda não cancelado. */
    edit(props: {
        description?: string;
        dueDate?: Date | null;
        categoryId?: FinancialCategoryId | null;
        counterparty?: string | null;
        notes?: string | null;
    }): void {
        if (this.isCanceled()) {
            throw new PreconditionException(FinancialEntryExceptions.canceled);
        }

        if (props.description !== undefined) {
            const description = props.description.trim();

            if (description.length === 0) {
                throw new InvalidInputException(FinancialEntryExceptions.description_required);
            }

            this.description = description;
        }

        if (props.dueDate !== undefined) this.dueDate = props.dueDate;

        if (props.categoryId !== undefined) this.categoryId = props.categoryId;

        if (props.counterparty !== undefined) this.counterparty = props.counterparty?.trim() || null;

        if (props.notes !== undefined) this.notes = props.notes?.trim() || null;

        this.update();
    }

    /** Cancela um lançamento sem baixa (ex.: despesa lançada por engano). */
    cancel(now = new Date()): void {
        if (this.isCanceled()) return;

        if (this.movements.length > 0) {
            throw new PreconditionException(FinancialEntryExceptions.cannot_cancel);
        }

        this.canceledAt = now;
        this.update();
    }

    /** Direção do dinheiro que liquida o lançamento: entra num a receber, sai num a pagar. */
    settlingDirection(): AccountMovementDirection {
        return this.direction === FinancialEntryDirection.PAYABLE
            ? AccountMovementDirection.OUT
            : AccountMovementDirection.IN;
    }

    private reversingDirection(): AccountMovementDirection {
        return this.direction === FinancialEntryDirection.PAYABLE
            ? AccountMovementDirection.IN
            : AccountMovementDirection.OUT;
    }

    /** Valor já liquidado (recebido ou pago), líquido de estornos. */
    receivedCents(): number {
        const signed = this.movements.reduce((total, movement) => total + movement.signedCents(), 0);

        return this.direction === FinancialEntryDirection.PAYABLE ? 0 - signed : signed;
    }

    remainingCents(): number {
        return Math.max(this.amountCents - this.receivedCents(), 0);
    }

    isSettled(): boolean {
        return this.receivedCents() >= this.amountCents;
    }

    /** Data do último recebimento, ou null se nada foi recebido. */
    lastReceivedAt(): Date | null {
        const direction = this.settlingDirection();
        const receipts = this.movements.filter((movement) => movement.direction === direction);

        if (receipts.length === 0) return null;

        return receipts.reduce(
            (latest, movement) => (movement.movedAt > latest ? movement.movedAt : latest),
            receipts[0].movedAt
        );
    }

    /** Distinct methods among the receipts that are still standing. */
    receivedMethods(): PaymentMethod[] {
        return [
            ...new Set(
                this.movements
                    .filter((movement) => movement.category === AccountMovementCategory.PAYMENT)
                    .filter((movement) => this.netOf(movement) > 0)
                    .map((movement) => movement.paymentMethod)
            ),
        ];
    }

    takePendingMovements(): AccountMovement[] {
        const pending = this.pendingMovements;

        this.pendingMovements = [];

        return pending;
    }

    receive(
        parts: ReceiptPart[],
        responsibleMemberId: ClinicMemberId,
        options: MovementOptions = {}
    ): AccountMovement[] {
        const movedAt = options.movedAt ?? new Date();
        const cashierId = options.cashierId ?? null;

        if (parts.length === 0) {
            throw new InvalidInputException(FinancialEntryExceptions.parts_required);
        }

        if (this.isCanceled()) {
            throw new PreconditionException(FinancialEntryExceptions.canceled);
        }

        if (this.isSettled()) {
            throw new PreconditionException(FinancialEntryExceptions.already_settled);
        }

        const total = parts.reduce((sum, part) => {
            assertCents(part.amountCents, false);

            if (!isLedgerPaymentMethod(part.paymentMethod)) {
                throw new InvalidInputException(FinancialEntryExceptions.method_not_allowed);
            }

            return sum + part.amountCents;
        }, 0);

        if (total > this.remainingCents()) {
            throw new PreconditionException(FinancialEntryExceptions.receipt_exceeds_remaining);
        }

        return parts.map((part) =>
            this.append({
                accountId: part.accountId,
                direction: this.settlingDirection(),
                category: AccountMovementCategory.PAYMENT,
                paymentMethod: part.paymentMethod,
                amountCents: part.amountCents,
                movedAt,
                reason: null,
                reversesMovementId: null,
                responsibleMemberId,
                cashierId,
            })
        );
    }

    /** Devolve tudo o que foi recebido: um movimento de saída para cada recebimento ainda em pé. */
    refundAll(reason: string, responsibleMemberId: ClinicMemberId, options: MovementOptions = {}): AccountMovement[] {
        const movedAt = options.movedAt ?? new Date();
        const cashierId = options.cashierId ?? null;
        const trimmed = reason.trim();

        if (trimmed.length === 0) {
            throw new InvalidInputException(FinancialEntryExceptions.refund_reason_required);
        }

        const settling = this.settlingDirection();
        const refunds = this.movements
            .filter((movement) => movement.direction === settling)
            .map((movement) => ({movement, net: this.netOf(movement)}))
            .filter(({net}) => net > 0)
            .map(({movement, net}) =>
                this.append({
                    accountId: movement.accountId,
                    direction: this.reversingDirection(),
                    category: AccountMovementCategory.REFUND,
                    paymentMethod: movement.paymentMethod,
                    amountCents: net,
                    movedAt,
                    reason: trimmed,
                    reversesMovementId: movement.id,
                    responsibleMemberId,
                    cashierId,
                })
            );

        if (refunds.length === 0) {
            throw new PreconditionException(FinancialEntryExceptions.nothing_to_refund);
        }

        return refunds;
    }

    changeAmount(amountCents: number): void {
        assertCents(amountCents, true);

        if (amountCents < this.receivedCents()) {
            throw new PreconditionException(FinancialEntryExceptions.amount_below_received);
        }

        this.amountCents = amountCents;
        this.update();
    }

    /** What is left of a receipt after the refunds that point at it. */
    private netOf(movement: AccountMovement): number {
        const reversed = this.movements
            .filter((other) => other.reversesMovementId?.equals(movement.id) === true)
            .reduce((total, other) => total + other.amountCents, 0);

        return movement.amountCents - reversed;
    }

    private append(
        props: Omit<
            AllEntityProps<AccountMovement>,
            'id' | 'clinicId' | 'entryId' | 'createdAt' | 'updatedAt' | 'deletedAt'
        >
    ): AccountMovement {
        const now = new Date();
        const movement = new AccountMovement({
            ...props,
            id: AccountMovementId.generate(),
            clinicId: this.clinicId,
            entryId: this.id,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });

        this.movements.push(movement);
        this.pendingMovements.push(movement);
        this.update();

        return movement;
    }

    toJSON(): EntityJson<FinancialEntry> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            direction: this.direction,
            originType: this.originType,
            appointmentPaymentId: this.appointmentPaymentId?.toJSON() ?? null,
            description: this.description,
            amountCents: this.amountCents,
            competencyDate: this.competencyDate.toJSON(),
            createdByMemberId: this.createdByMemberId.toJSON(),
            originId: this.originId,
            categoryId: this.categoryId?.toJSON() ?? null,
            counterparty: this.counterparty,
            dueDate: this.dueDate?.toJSON() ?? null,
            seriesId: this.seriesId,
            seriesNumber: this.seriesNumber,
            seriesCount: this.seriesCount,
            notes: this.notes,
            canceledAt: this.canceledAt?.toJSON() ?? null,
            movements: this.movements.map((movement) => movement.toJSON()),
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function addMonths(date: Date, months: number): Date {
    const result = new Date(date);
    const day = result.getUTCDate();

    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + months);
    // Dia 31 vira o último dia do mês quando o mês é mais curto.
    const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();

    result.setUTCDate(Math.min(day, lastDay));

    return result;
}

function startOfDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function assertCents(value: number, allowZero: boolean): void {
    if (!Number.isSafeInteger(value) || value < 0 || (!allowZero && value === 0)) {
        throw new InvalidInputException(FinancialEntryExceptions.invalid_amount);
    }
}

export class FinancialEntryId extends EntityId<'FinancialEntryId'> {
    static from(value: string): FinancialEntryId {
        return new FinancialEntryId(value);
    }

    static generate(): FinancialEntryId {
        return new FinancialEntryId();
    }
}
