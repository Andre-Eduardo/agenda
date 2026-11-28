import {Injectable} from '@nestjs/common';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {CashierGate} from '@domain/cashier/services/cashier-gate.service';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {FinancialAccount, FinancialAccountExceptions, FinancialAccountType} from '@domain/financial-account/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import {CardRepository} from '@domain/financial-entry/card.repository';
import {
    CARD_METHODS,
    CardExceptions,
    FinancialEntryDirection,
    FinancialEntryExceptions,
    isLedgerPaymentMethod,
} from '@domain/financial-entry/entities';
import type {AccountMovement, CardReceivable, FinancialEntry, ReceiptPart} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';

export type ReceiptRequest = {
    paymentMethod: PaymentMethod;
    amountCents: number;
    accountId?: FinancialAccountId | null;
    /** Parcelas no crédito (1 = à vista). */
    installments?: number | null;
};

export type LedgerOptions = {
    /**
     * Baixa feita no balcão (padrão): com o módulo de caixa ligado, exige o caixa aberto
     * do membro. Falso para baixas que não passam pelo balcão (ex.: depósito do convênio).
     */
    counter?: boolean;
    movedAt?: Date;
};

/** Conta padrão que recebe cada forma de pagamento quando nenhuma conta é escolhida. */
export const DEFAULT_ACCOUNT_TYPE_BY_METHOD: Partial<Record<PaymentMethod, FinancialAccountType>> = {
    [PaymentMethod.CASH]: FinancialAccountType.CASH_DRAWER,
    [PaymentMethod.PIX]: FinancialAccountType.BANK,
    [PaymentMethod.BANK_TRANSFER]: FinancialAccountType.BANK,
    [PaymentMethod.CREDIT_CARD]: FinancialAccountType.CARD_MACHINE,
    [PaymentMethod.DEBIT_CARD]: FinancialAccountType.CARD_MACHINE,
};

/**
 * Operações de dinheiro de qualquer lançamento: escolhe a conta, exige o caixa aberto
 * quando o módulo está ligado, grava os movimentos. Ver docs/financial-ledger.md.
 */
@Injectable()
export class FinancialLedger {
    constructor(
        private readonly financialAccountRepository: FinancialAccountRepository,
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly cashierGate: CashierGate,
        private readonly cardRepository: CardRepository
    ) {}

    /**
     * Liquida o lançamento com as partes informadas, cada uma na conta escolhida ou na padrão
     * da forma: entrada num a receber, saída num a pagar. Recebimento em cartão com taxa
     * cadastrada gera a taxa e as parcelas a receber da adquirente.
     */
    async receive(
        entry: FinancialEntry,
        receipts: ReceiptRequest[],
        memberId: ClinicMemberId,
        options: LedgerOptions = {}
    ): Promise<AccountMovement[]> {
        const parts = await this.resolveParts(entry.clinicId, receipts);
        const cashierId = await this.cashierFor(entry, parts, memberId, options);
        const movements = entry.receive(parts, memberId, {cashierId, movedAt: options.movedAt});

        await this.financialEntryRepository.save(entry);

        if (entry.direction === FinancialEntryDirection.RECEIVABLE) {
            await this.applyCardFees(movements, receipts);
        }

        return movements;
    }

    async refund(
        entry: FinancialEntry,
        reason: string,
        memberId: ClinicMemberId,
        options: LedgerOptions = {}
    ): Promise<AccountMovement[]> {
        const standing = entry.movements.map((movement) => movement.id);
        const cashierId = await this.cashierFor(entry, entry.movements, memberId, options);
        const movements = entry.refundAll(reason, memberId, {cashierId, movedAt: options.movedAt});

        await this.financialEntryRepository.save(entry);

        // O que a adquirente ainda não depositou deixa de ser esperado.
        const receivables = await this.cardRepository.findReceivablesByPayments(standing);

        receivables.forEach((receivable) => receivable.cancel());
        await this.cardRepository.saveReceivables(receivables);

        return movements;
    }

    /**
     * Caixa do turno para a baixa: todo recebimento no balcão passa pelo caixa; num
     * pagamento, só o dinheiro em espécie sai do caixa.
     */
    private cashierFor(
        entry: FinancialEntry,
        parts: ReadonlyArray<{paymentMethod: PaymentMethod}>,
        memberId: ClinicMemberId,
        options: LedgerOptions
    ) {
        if (options.counter === false) return Promise.resolve(null);

        if (
            entry.direction === FinancialEntryDirection.PAYABLE &&
            !parts.some((part) => part.paymentMethod === PaymentMethod.CASH)
        ) {
            return Promise.resolve(null);
        }

        return this.cashierGate.cashierForCounter(entry.clinicId, memberId);
    }

    private async applyCardFees(movements: AccountMovement[], receipts: ReceiptRequest[]): Promise<void> {
        const fees: AccountMovement[] = [];
        const receivables: CardReceivable[] = [];

        for (const [index, movement] of movements.entries()) {
            if (!CARD_METHODS.includes(movement.paymentMethod)) continue;

            const installments = receipts[index]?.installments ?? 1;

            if (movement.paymentMethod === PaymentMethod.DEBIT_CARD && installments !== 1) {
                throw new PreconditionException(CardExceptions.invalid_installments);
            }

            const rule = await this.cardRepository.findRule(movement.accountId, movement.paymentMethod, installments);

            if (rule === null) continue;

            const applied = rule.apply(movement, installments);

            if (applied.fee !== null) fees.push(applied.fee);

            receivables.push(...applied.receivables);
        }

        await this.financialEntryRepository.saveMovements(fees);
        await this.cardRepository.saveReceivables(receivables);
    }

    async resolveParts(clinicId: ClinicId, receipts: ReceiptRequest[]): Promise<ReceiptPart[]> {
        const parts: ReceiptPart[] = [];

        for (const receipt of receipts) {
            const account = await this.resolveAccount(clinicId, receipt.paymentMethod, receipt.accountId ?? null);

            parts.push({accountId: account.id, paymentMethod: receipt.paymentMethod, amountCents: receipt.amountCents});
        }

        return parts;
    }

    async resolveAccount(
        clinicId: ClinicId,
        method: PaymentMethod,
        accountId: FinancialAccountId | null
    ): Promise<FinancialAccount> {
        const type = DEFAULT_ACCOUNT_TYPE_BY_METHOD[method];

        if (type === undefined || !isLedgerPaymentMethod(method)) {
            throw new PreconditionException(FinancialEntryExceptions.method_not_allowed);
        }

        const account =
            accountId === null
                ? await this.defaultAccount(clinicId, type)
                : await this.accountOfClinic(clinicId, accountId);

        return account;
    }

    /** Conta ativa da clínica, ou 404. */
    async accountOfClinic(clinicId: ClinicId, accountId: FinancialAccountId): Promise<FinancialAccount> {
        const account = await this.financialAccountRepository.findById(accountId);

        if (account === null || !account.clinicId.equals(clinicId)) {
            throw new ResourceNotFoundException(FinancialAccountExceptions.not_found, accountId.toString());
        }

        account.assertCanReceive();

        return account;
    }

    /** Conta padrão do tipo, criada na primeira vez que a clínica precisa dela. */
    async defaultAccount(clinicId: ClinicId, type: FinancialAccountType): Promise<FinancialAccount> {
        const existing = await this.financialAccountRepository.findDefault(clinicId, type);

        if (existing !== null) return existing;

        const account = FinancialAccount.createDefault(clinicId, type);

        await this.financialAccountRepository.save(account);

        return account;
    }
}
