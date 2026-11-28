import {Module} from '@nestjs/common';
import {
    CashFlowController,
    FinancialCategoryController,
    FinancialEntryController,
} from '@application/financial-entry/controllers';
import {
    CancelFinancialEntryService,
    CreateFinancialCategoryService,
    CreateFinancialEntryService,
    FinancialEntryView,
    GetCashFlowService,
    GetFinancialEntryService,
    ListFinancialCategoriesService,
    ListFinancialEntriesService,
    RefundFinancialEntryService,
    SettleFinancialEntryService,
    UpdateFinancialCategoryService,
    UpdateFinancialEntryService,
} from '@application/financial-entry/services';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [FinancialEntryController, FinancialCategoryController, CashFlowController],
    providers: [
        ...LEDGER_PROVIDERS,
        FinancialEntryView,
        ListFinancialEntriesService,
        GetFinancialEntryService,
        CreateFinancialEntryService,
        UpdateFinancialEntryService,
        SettleFinancialEntryService,
        RefundFinancialEntryService,
        CancelFinancialEntryService,
        ListFinancialCategoriesService,
        CreateFinancialCategoryService,
        UpdateFinancialCategoryService,
        GetCashFlowService,
    ],
})
export class FinancialEntryModule {}
