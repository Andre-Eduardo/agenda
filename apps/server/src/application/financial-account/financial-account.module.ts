import {Module} from '@nestjs/common';
import {
    CardFeeRuleController,
    CardReceivableController,
    FinancialAccountController,
} from '@application/financial-account/controllers';
import {
    CreateCardFeeRuleService,
    CreateFinancialAccountService,
    DeleteCardFeeRuleService,
    ListCardFeeRulesService,
    ListCardReceivablesService,
    SettleCardReceivablesService,
    UpdateCardFeeRuleService,
    GetAccountStatementService,
    ListFinancialAccountsService,
    UpdateFinancialAccountService,
} from '@application/financial-account/services';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [FinancialAccountController, CardFeeRuleController, CardReceivableController],
    providers: [
        ...LEDGER_PROVIDERS,
        ListFinancialAccountsService,
        CreateFinancialAccountService,
        UpdateFinancialAccountService,
        GetAccountStatementService,
        ListCardFeeRulesService,
        CreateCardFeeRuleService,
        UpdateCardFeeRuleService,
        DeleteCardFeeRuleService,
        ListCardReceivablesService,
        SettleCardReceivablesService,
    ],
})
export class FinancialAccountModule {}
