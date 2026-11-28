import {Module} from '@nestjs/common';
import {FinancialAccountController} from '@application/financial-account/controllers';
import {
    CreateFinancialAccountService,
    GetAccountStatementService,
    ListFinancialAccountsService,
    UpdateFinancialAccountService,
} from '@application/financial-account/services';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [FinancialAccountController],
    providers: [
        ...LEDGER_PROVIDERS,
        ListFinancialAccountsService,
        CreateFinancialAccountService,
        UpdateFinancialAccountService,
        GetAccountStatementService,
    ],
})
export class FinancialAccountModule {}
