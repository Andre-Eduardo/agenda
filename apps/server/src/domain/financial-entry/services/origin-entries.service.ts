import {Injectable} from '@nestjs/common';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {
    FinancialCategoryKind,
    FinancialEntry,
    FinancialEntryDirection,
    FinancialEntryOriginType,
} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FinancialCategoryCatalog} from '@domain/financial-entry/services/financial-category-catalog.service';
import {FinancialLedger} from '@domain/financial-entry/services/financial-ledger.service';
import type {InsuranceClaim} from '@domain/insurance-claim/entities';
import type {PatientPackage} from '@domain/patient-package/entities';
import type {PatientSubscription} from '@domain/patient-subscription/entities';

export const SYSTEM_CATEGORY = {
    packages: 'Pacotes',
    subscriptions: 'Assinaturas',
    insurance: 'Convênios',
    payouts: 'Repasse a profissionais',
} as const;

/**
 * Lançamentos que nascem de outros registros (venda de pacote, mensalidade de assinatura).
 * Cada origem gera o seu lançamento uma vez só.
 */
@Injectable()
export class OriginEntries {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialCategoryCatalog: FinancialCategoryCatalog,
        private readonly financialLedger: FinancialLedger
    ) {}

    /** A receber da venda do pacote: o valor cheio, na data da compra. */
    async packageSale(
        patientPackage: PatientPackage,
        patientName: string,
        memberId: ClinicMemberId
    ): Promise<FinancialEntry> {
        const [existing] = await this.financialEntryRepository.findByOrigin(
            FinancialEntryOriginType.PACKAGE_SALE,
            patientPackage.id.toString()
        );

        if (existing !== undefined) return existing;

        const category = await this.financialCategoryCatalog.system(
            patientPackage.clinicId,
            FinancialCategoryKind.INCOME,
            SYSTEM_CATEGORY.packages
        );
        const entry = FinancialEntry.open({
            clinicId: patientPackage.clinicId,
            direction: FinancialEntryDirection.RECEIVABLE,
            originType: FinancialEntryOriginType.PACKAGE_SALE,
            originId: patientPackage.id.toString(),
            description: `Pacote ${patientPackage.planNameSnapshot}`,
            amountCents: centsFromBrl(patientPackage.priceBrl),
            competencyDate: patientPackage.purchasedAt,
            dueDate: patientPackage.purchasedAt,
            categoryId: category.id,
            counterparty: patientName,
            createdByMemberId: memberId,
        });

        await this.financialEntryRepository.save(entry);

        return entry;
    }

    /** Mensalidade do período atual da assinatura, vencendo no início do período. */
    async subscriptionFee(
        subscription: PatientSubscription,
        patientName: string | null,
        memberId: ClinicMemberId
    ): Promise<FinancialEntry> {
        const periodStart = subscription.currentPeriodStart;
        const existing = await this.financialEntryRepository.findByOrigin(
            FinancialEntryOriginType.PATIENT_SUBSCRIPTION,
            subscription.id.toString()
        );
        const same = existing.find((entry) => entry.competencyDate.getTime() === periodStart.getTime());

        if (same !== undefined) return same;

        const category = await this.financialCategoryCatalog.system(
            subscription.clinicId,
            FinancialCategoryKind.INCOME,
            SYSTEM_CATEGORY.subscriptions
        );
        const month = periodStart.toISOString().slice(0, 7);
        const entry = FinancialEntry.open({
            clinicId: subscription.clinicId,
            direction: FinancialEntryDirection.RECEIVABLE,
            originType: FinancialEntryOriginType.PATIENT_SUBSCRIPTION,
            originId: subscription.id.toString(),
            description: `Mensalidade ${subscription.planNameSnapshot} (${month})`,
            amountCents: centsFromBrl(subscription.priceBrlSnapshot),
            competencyDate: periodStart,
            dueDate: periodStart,
            categoryId: category.id,
            counterparty: patientName,
            createdByMemberId: memberId,
        });

        await this.financialEntryRepository.save(entry);

        return entry;
    }

    /**
     * Guia paga pela operadora: o valor aprovado (já sem a glosa) entra na conta bancária
     * padrão. Num recurso pago depois, entra só a diferença.
     */
    async insuranceClaimPaid(
        claim: InsuranceClaim,
        description: string,
        memberId: ClinicMemberId
    ): Promise<FinancialEntry | null> {
        const approvedCents = centsFromBrl(claim.approvedAmountBrl ?? 0);
        let [entry] = await this.financialEntryRepository.findByOrigin(
            FinancialEntryOriginType.INSURANCE_CLAIM,
            claim.id.toString()
        );

        if (entry === undefined) {
            if (approvedCents <= 0) return null;

            const category = await this.financialCategoryCatalog.system(
                claim.clinicId,
                FinancialCategoryKind.INCOME,
                SYSTEM_CATEGORY.insurance
            );

            entry = FinancialEntry.open({
                clinicId: claim.clinicId,
                direction: FinancialEntryDirection.RECEIVABLE,
                originType: FinancialEntryOriginType.INSURANCE_CLAIM,
                originId: claim.id.toString(),
                description,
                amountCents: approvedCents,
                competencyDate: claim.resolvedAt ?? new Date(),
                dueDate: claim.resolvedAt ?? new Date(),
                categoryId: category.id,
                createdByMemberId: memberId,
            });
        } else if (approvedCents > entry.amountCents) {
            entry.changeAmount(approvedCents);
        }

        await this.financialEntryRepository.save(entry);

        const remaining = Math.min(entry.remainingCents(), approvedCents - entry.receivedCents());

        if (remaining > 0) {
            await this.financialLedger.receive(
                entry,
                [{paymentMethod: PaymentMethod.BANK_TRANSFER, amountCents: remaining, accountId: null}],
                memberId,
                {counter: false}
            );
        }

        return entry;
    }
}
