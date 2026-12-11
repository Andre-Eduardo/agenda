import {Module} from '@nestjs/common';
import {RateLimitModule} from '@application/@shared/rate-limit/rate-limit.module';
import {AuthController} from '@application/auth/controllers';
import {
    ManageSessionsService,
    RefreshSessionService,
    RequestPasswordResetService,
    ResetPasswordService,
    SignInService,
    SignOutService,
} from '@application/auth/services';
import {PasswordResetMailer} from '@domain/user/password-reset-mailer';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';
import {SesPasswordResetMailer} from '@infrastructure/notification/ses-password-reset.mailer';
import {LoginAttempts} from './services/login-attempts';
import {SessionAccess} from './services/session-access';

@Module({
    imports: [InfrastructureModule, RateLimitModule],
    controllers: [AuthController],
    providers: [
        SignInService,
        ManageSessionsService,
        RefreshSessionService,
        SessionAccess,
        LoginAttempts,
        SignOutService,
        RequestPasswordResetService,
        ResetPasswordService,
        {provide: PasswordResetMailer, useClass: SesPasswordResetMailer},
    ],
})
export class AuthModule {}
