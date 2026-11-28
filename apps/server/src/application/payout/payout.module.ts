import {Module} from '@nestjs/common';
import {LEDGER_PROVIDERS} from '@application/financial-account/ledger.providers';
import {PayoutController, PayoutRuleController} from '@application/payout/controllers';
import {
    CancelPayoutService,
    ClosePayoutService,
    CreatePayoutRuleService,
    DeletePayoutRuleService,
    GetPayoutService,
    ListPayoutRulesService,
    ListPayoutsService,
    PreviewPayoutService,
    UpdatePayoutRuleService,
} from '@application/payout/services';
import {Authorizer, createAuthorizer} from '@domain/auth/authorizer';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {PayoutCalculator} from '@domain/payout/services';
import {UserRepository} from '@domain/user/user.repository';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [PayoutRuleController, PayoutController],
    providers: [
        ...LEDGER_PROVIDERS,
        PayoutCalculator,
        ListPayoutRulesService,
        CreatePayoutRuleService,
        UpdatePayoutRuleService,
        DeletePayoutRuleService,
        PreviewPayoutService,
        ClosePayoutService,
        ListPayoutsService,
        GetPayoutService,
        CancelPayoutService,
        {
            provide: Authorizer,
            useFactory: createAuthorizer,
            inject: [UserRepository, ClinicMemberRepository, ClinicLicenseRepository, ClinicRepository],
        },
    ],
})
export class PayoutModule {}
