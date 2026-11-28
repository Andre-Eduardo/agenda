import {Injectable} from '@nestjs/common';
import {PreconditionException} from '@domain/@shared/exceptions';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {AppointmentPaymentStatus} from '@domain/appointment-payment/entities';
import type {AppointmentPayment} from '@domain/appointment-payment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {FinancialEntry, FinancialEntryExceptions} from '@domain/financial-entry/entities';
import type {AccountMovement} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FinancialLedger, type ReceiptRequest} from '@domain/financial-entry/services/financial-ledger.service';

export {
    DEFAULT_ACCOUNT_TYPE_BY_METHOD,
    type ReceiptRequest,
} from '@domain/financial-entry/services/financial-ledger.service';

/**
 * Liga o pagamento da consulta ao livro-caixa: abre a obrigação, registra recebimentos
 * (inclusive em partes e com formas diferentes), estorna e mantém o status do pagamento
 * alinhado ao que de fato entrou. Ver docs/financial-ledger.md.
 */
@Injectable()
export class AppointmentLedger {
    constructor(
        private readonly financialLedger: FinancialLedger,
        private readonly financialEntryRepository: FinancialEntryRepository
    ) {}

    find(payment: AppointmentPayment): Promise<FinancialEntry | null> {
        return this.financialEntryRepository.findByAppointmentPaymentId(payment.id);
    }

    /** Abre a obrigação do pagamento, se ainda não existir. */
    async open(
        payment: AppointmentPayment,
        amountCents: number,
        competencyDate: Date,
        memberId: ClinicMemberId
    ): Promise<FinancialEntry> {
        const existing = await this.find(payment);

        if (existing !== null) return existing;

        const entry = FinancialEntry.openAppointmentReceivable({
            clinicId: payment.clinicId,
            appointmentPaymentId: payment.id,
            amountCents,
            competencyDate,
            createdByMemberId: memberId,
        });

        await this.financialEntryRepository.save(entry);

        return entry;
    }

    async receive(
        payment: AppointmentPayment,
        entry: FinancialEntry,
        receipts: ReceiptRequest[],
        memberId: ClinicMemberId
    ): Promise<AccountMovement[]> {
        if (
            payment.status === AppointmentPaymentStatus.REFUNDED ||
            payment.status === AppointmentPaymentStatus.EXEMPT
        ) {
            throw new PreconditionException(FinancialEntryExceptions.already_settled);
        }

        const movements = await this.financialLedger.receive(entry, receipts, memberId);

        this.reflect(payment, entry);

        return movements;
    }

    refund(entry: FinancialEntry, reason: string, memberId: ClinicMemberId): Promise<AccountMovement[]> {
        return this.financialLedger.refund(entry, reason, memberId);
    }

    async changeAmount(payment: AppointmentPayment, entry: FinancialEntry, amountCents: number): Promise<void> {
        entry.changeAmount(amountCents);
        await this.financialEntryRepository.save(entry);
        this.reflect(payment, entry);
    }

    /** Alinha forma, valor, status e data do pagamento ao livro-caixa. */
    reflect(payment: AppointmentPayment, entry: FinancialEntry): void {
        payment.reflectLedger({
            amountBrl: brlFromCents(entry.amountCents),
            isSettled: entry.isSettled(),
            lastReceivedAt: entry.lastReceivedAt(),
            receivedMethods: entry.receivedMethods(),
        });
    }
}
