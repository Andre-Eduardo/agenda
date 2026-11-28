import {Injectable} from '@nestjs/common';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {
    FinancialCategoryKind,
    FinancialEntry,
    FinancialEntryDirection,
    FinancialEntryOriginType,
} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FinancialCategoryCatalog} from '@domain/financial-entry/services/financial-category-catalog.service';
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
        private readonly financialCategoryCatalog: FinancialCategoryCatalog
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
}
