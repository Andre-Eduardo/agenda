import {Module} from '@nestjs/common';
import {CashierController} from '@application/cashier/controllers';
import {
    CashierView,
    CloseCashierService,
    GetCashierService,
    GetCurrentCashierService,
    ListCashiersService,
    OpenCashierService,
    ReconcileCashierService,
    ReinforceCashierService,
    WithdrawCashierService,
} from '@application/cashier/services';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {Authorizer, createAuthorizer} from '@domain/auth/authorizer';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {UserRepository} from '@domain/user/user.repository';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [CashierController],
    providers: [
        ...LEDGER_PROVIDERS,
        CashierView,
        OpenCashierService,
        GetCurrentCashierService,
        GetCashierService,
        ListCashiersService,
        ReinforceCashierService,
        WithdrawCashierService,
        CloseCashierService,
        ReconcileCashierService,
        {
            provide: Authorizer,
            useFactory: createAuthorizer,
            inject: [UserRepository, ClinicMemberRepository, ClinicLicenseRepository, ClinicRepository],
        },
    ],
})
export class CashierModule {}
