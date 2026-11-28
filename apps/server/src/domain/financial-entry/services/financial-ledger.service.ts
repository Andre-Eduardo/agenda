import {Injectable} from '@nestjs/common';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {CashierGate} from '@domain/cashier/services/cashier-gate.service';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {FinancialAccount, FinancialAccountExceptions, FinancialAccountType} from '@domain/financial-account/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import {FinancialEntryExceptions, isLedgerPaymentMethod} from '@domain/financial-entry/entities';
import type {AccountMovement, FinancialEntry, ReceiptPart} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';

export type ReceiptRequest = {
    paymentMethod: PaymentMethod;
    amountCents: number;
    accountId?: FinancialAccountId | null;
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
        private readonly cashierGate: CashierGate
    ) {}

    /** Recebe (a receber) as partes informadas, cada uma na conta escolhida ou na padrão da forma. */
    async receive(entry: FinancialEntry, receipts: ReceiptRequest[], memberId: ClinicMemberId): Promise<AccountMovement[]> {
        const parts = await this.resolveParts(entry.clinicId, receipts);
        const cashierId = await this.cashierGate.cashierForCounter(entry.clinicId, memberId);
        const movements = entry.receive(parts, memberId, {cashierId});

        await this.financialEntryRepository.save(entry);

        return movements;
    }

    async refund(entry: FinancialEntry, reason: string, memberId: ClinicMemberId): Promise<AccountMovement[]> {
        const cashierId = await this.cashierGate.cashierForCounter(entry.clinicId, memberId);
        const movements = entry.refundAll(reason, memberId, {cashierId});

        await this.financialEntryRepository.save(entry);

        return movements;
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

        if (accountId !== null) {
            return this.accountOfClinic(clinicId, accountId);
        }

        return this.defaultAccount(clinicId, type);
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
