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
    type AccountMovementId,
} from '@domain/financial-entry/entities/account-movement.entity';

export const CardExceptions = {
    rule_not_found: 'card_fee_rule.not_found',
    rule_exists: 'card_fee_rule.already_exists',
    invalid_rule: 'card_fee_rule.invalid',
    card_account_required: 'card_fee_rule.card_account_required',
    receivable_not_found: 'card_receivable.not_found',
    not_pending: 'card_receivable.not_pending',
    invalid_installments: 'card_receivable.invalid_installments',
    same_account: 'card_receivable.same_account',
} as const;

export const CARD_METHODS: readonly PaymentMethod[] = [PaymentMethod.CREDIT_CARD, PaymentMethod.DEBIT_CARD];

const DAY_MS = 24 * 60 * 60 * 1000;
const INSTALLMENT_INTERVAL_DAYS = 30;

/** Taxa da adquirente para uma maquininha, forma (crédito/débito) e número de parcelas. */
export class CardFeeRule extends AggregateRoot<CardFeeRuleId> {
    clinicId: ClinicId;
    accountId: FinancialAccountId;
    paymentMethod: PaymentMethod;
    installments: number;
    /** Centésimos de ponto percentual: 3,49% = 349. */
    feeBps: number;
    settlementDays: number;

    constructor(props: AllEntityProps<CardFeeRule>) {
        super(props);
        this.clinicId = props.clinicId;
        this.accountId = props.accountId;
        this.paymentMethod = props.paymentMethod;
        this.installments = props.installments;
        this.feeBps = props.feeBps;
        this.settlementDays = props.settlementDays;
        assertRule(this);
    }

    static create(props: {
        clinicId: ClinicId;
        accountId: FinancialAccountId;
        paymentMethod: PaymentMethod;
        installments: number;
        feeBps: number;
        settlementDays: number;
    }): CardFeeRule {
        const now = new Date();

        return new CardFeeRule({
            ...props,
            id: CardFeeRuleId.generate(),
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    change(props: {feeBps: number; settlementDays: number}): void {
        this.feeBps = props.feeBps;
        this.settlementDays = props.settlementDays;
        assertRule(this);
        this.update();
    }

    feeOf(grossCents: number): number {
        return Math.round((grossCents * this.feeBps) / 10_000);
    }

    /**
     * Desconta a taxa do recebimento e divide o líquido nas parcelas que a adquirente vai
     * depositar: a primeira em `settlementDays`, as seguintes a cada 30 dias.
     */
    apply(
        payment: AccountMovement,
        installments: number
    ): {fee: AccountMovement | null; receivables: CardReceivable[]} {
        const feeCents = this.feeOf(payment.amountCents);
        const fee =
            feeCents > 0
                ? AccountMovement.create({
                      clinicId: payment.clinicId,
                      // A taxa não abate o lançamento: o paciente pagou o valor cheio.
                      entryId: null,
                      cashierId: null,
                      accountId: payment.accountId,
                      direction: AccountMovementDirection.OUT,
                      category: AccountMovementCategory.FEE,
                      paymentMethod: payment.paymentMethod,
                      amountCents: feeCents,
                      movedAt: payment.movedAt,
                      reason: `Taxa ${(this.feeBps / 100).toFixed(2).replace('.', ',')}%`,
                      reversesMovementId: payment.id,
                      responsibleMemberId: payment.responsibleMemberId,
                  })
                : null;

        return {fee, receivables: CardReceivable.split(payment, installments, feeCents, this.settlementDays)};
    }

    toJSON(): EntityJson<CardFeeRule> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            accountId: this.accountId.toJSON(),
            paymentMethod: this.paymentMethod,
            installments: this.installments,
            feeBps: this.feeBps,
            settlementDays: this.settlementDays,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function assertRule(rule: CardFeeRule): void {
    const valid =
        CARD_METHODS.includes(rule.paymentMethod) &&
        Number.isInteger(rule.installments) &&
        rule.installments >= 1 &&
        rule.installments <= 24 &&
        (rule.paymentMethod === PaymentMethod.CREDIT_CARD || rule.installments === 1) &&
        Number.isInteger(rule.feeBps) &&
        rule.feeBps >= 0 &&
        rule.feeBps <= 10_000 &&
        Number.isInteger(rule.settlementDays) &&
        rule.settlementDays >= 0 &&
        rule.settlementDays <= 400;

    if (!valid) {
        throw new InvalidInputException(CardExceptions.invalid_rule);
    }
}

export enum CardReceivableStatus {
    PENDING = 'PENDING',
    SETTLED = 'SETTLED',
    CANCELED = 'CANCELED',
}

/** Parcela de um recebimento em cartão que a adquirente ainda vai depositar. */
export class CardReceivable extends AggregateRoot<CardReceivableId> {
    clinicId: ClinicId;
    accountId: FinancialAccountId;
    paymentMovementId: AccountMovementId;
    paymentMethod: PaymentMethod;
    installmentNumber: number;
    installmentCount: number;
    grossCents: number;
    feeCents: number;
    netCents: number;
    expectedAt: Date;
    status: CardReceivableStatus;
    settledAt: Date | null;
    destinationAccountId: FinancialAccountId | null;

    constructor(props: AllEntityProps<CardReceivable>) {
        super(props);
        this.clinicId = props.clinicId;
        this.accountId = props.accountId;
        this.paymentMovementId = props.paymentMovementId;
        this.paymentMethod = props.paymentMethod;
        this.installmentNumber = props.installmentNumber;
        this.installmentCount = props.installmentCount;
        this.grossCents = props.grossCents;
        this.feeCents = props.feeCents;
        this.netCents = props.netCents;
        this.expectedAt = props.expectedAt;
        this.status = props.status;
        this.settledAt = props.settledAt;
        this.destinationAccountId = props.destinationAccountId;
    }

    /** Divide bruto e taxa nas parcelas; os centavos que sobram ficam na primeira. */
    static split(
        payment: AccountMovement,
        installments: number,
        feeCents: number,
        settlementDays: number
    ): CardReceivable[] {
        if (!Number.isInteger(installments) || installments < 1 || installments > 24) {
            throw new InvalidInputException(CardExceptions.invalid_installments);
        }

        const now = new Date();
        const gross = spread(payment.amountCents, installments);
        const fees = spread(feeCents, installments);

        return gross.map(
            (grossCents, index) =>
                new CardReceivable({
                    id: CardReceivableId.generate(),
                    clinicId: payment.clinicId,
                    accountId: payment.accountId,
                    paymentMovementId: payment.id,
                    paymentMethod: payment.paymentMethod,
                    installmentNumber: index + 1,
                    installmentCount: installments,
                    grossCents,
                    feeCents: fees[index],
                    netCents: grossCents - fees[index],
                    expectedAt: new Date(
                        payment.movedAt.getTime() + (settlementDays + INSTALLMENT_INTERVAL_DAYS * index) * DAY_MS
                    ),
                    status: CardReceivableStatus.PENDING,
                    settledAt: null,
                    destinationAccountId: null,
                    createdAt: now,
                    updatedAt: now,
                    deletedAt: null,
                })
        );
    }

    /**
     * Baixa do depósito da adquirente: o líquido sai da maquininha e entra na conta de
     * destino (banco), como transferência.
     */
    settle(destinationAccountId: FinancialAccountId, memberId: ClinicMemberId, now = new Date()): AccountMovement[] {
        if (this.status !== CardReceivableStatus.PENDING) {
            throw new PreconditionException(CardExceptions.not_pending);
        }

        this.status = CardReceivableStatus.SETTLED;
        this.settledAt = now;
        this.destinationAccountId = destinationAccountId;
        this.update();

        if (this.netCents === 0) return [];

        const reason = `Depósito da adquirente (${this.installmentNumber}/${this.installmentCount})`;
        const transfer = (accountId: FinancialAccountId, direction: AccountMovementDirection): AccountMovement =>
            AccountMovement.create({
                clinicId: this.clinicId,
                entryId: null,
                cashierId: null,
                accountId,
                direction,
                category: AccountMovementCategory.TRANSFER,
                paymentMethod: this.paymentMethod,
                amountCents: this.netCents,
                movedAt: now,
                reason,
                reversesMovementId: null,
                responsibleMemberId: memberId,
            });

        return [
            transfer(this.accountId, AccountMovementDirection.OUT),
            transfer(destinationAccountId, AccountMovementDirection.IN),
        ];
    }

    /** O recebimento foi estornado antes do depósito. */
    cancel(): void {
        if (this.status !== CardReceivableStatus.PENDING) return;

        this.status = CardReceivableStatus.CANCELED;
        this.update();
    }

    toJSON(): EntityJson<CardReceivable> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            accountId: this.accountId.toJSON(),
            paymentMovementId: this.paymentMovementId.toJSON(),
            paymentMethod: this.paymentMethod,
            installmentNumber: this.installmentNumber,
            installmentCount: this.installmentCount,
            grossCents: this.grossCents,
            feeCents: this.feeCents,
            netCents: this.netCents,
            expectedAt: this.expectedAt.toJSON(),
            status: this.status,
            settledAt: this.settledAt?.toJSON() ?? null,
            destinationAccountId: this.destinationAccountId?.toJSON() ?? null,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function spread(total: number, parts: number): number[] {
    const base = Math.floor(total / parts);
    const rest = total - base * parts;

    return Array.from({length: parts}, (_, index) => base + (index === 0 ? rest : 0));
}

export class CardFeeRuleId extends EntityId<'CardFeeRuleId'> {
    static from(value: string): CardFeeRuleId {
        return new CardFeeRuleId(value);
    }

    static generate(): CardFeeRuleId {
        return new CardFeeRuleId();
    }
}

export class CardReceivableId extends EntityId<'CardReceivableId'> {
    static from(value: string): CardReceivableId {
        return new CardReceivableId(value);
    }

    static generate(): CardReceivableId {
        return new CardReceivableId();
    }
}
