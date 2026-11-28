import type {PaginatedList} from '@domain/@shared/repository';
import type {PaymentMethod} from '@domain/appointment-payment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import type {
    AccountMovementId,
    CardFeeRule,
    CardFeeRuleId,
    CardReceivable,
    CardReceivableId,
    CardReceivableStatus,
} from '@domain/financial-entry/entities';

export type CardReceivableFilter = {
    clinicId: ClinicId;
    status?: CardReceivableStatus;
    accountId?: FinancialAccountId;
    from?: Date;
    to?: Date;
};

export interface CardRepository {
    findRuleById(id: CardFeeRuleId): Promise<CardFeeRule | null>;
    findRule(accountId: FinancialAccountId, method: PaymentMethod, installments: number): Promise<CardFeeRule | null>;
    listRules(clinicId: ClinicId): Promise<CardFeeRule[]>;
    saveRule(rule: CardFeeRule): Promise<void>;
    deleteRule(id: CardFeeRuleId): Promise<void>;
    findReceivablesByIds(ids: CardReceivableId[]): Promise<CardReceivable[]>;
    findReceivablesByPayments(paymentMovementIds: AccountMovementId[]): Promise<CardReceivable[]>;
    listReceivables(
        filter: CardReceivableFilter,
        page: number,
        pageSize: number
    ): Promise<PaginatedList<CardReceivable> & {totalNetCents: number}>;
    saveReceivables(receivables: CardReceivable[]): Promise<void>;
}

export abstract class CardRepository {}
