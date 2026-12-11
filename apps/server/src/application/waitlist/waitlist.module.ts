import {Module} from '@nestjs/common';
import {AppointmentModule} from '@application/appointment/appointment.module';
import {AttendanceModule} from '@application/attendance/attendance.module';
import {WaitlistController} from '@application/waitlist/controllers';
import {WaitlistOfferService, WaitlistService} from '@application/waitlist/services';
import {EnvConfigService} from '@infrastructure/config';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';
import {NOTIFICATION_PROVIDERS} from '@infrastructure/notification/notification-provider.token';
import {
    NOTIFICATION_PROVIDER_FACTORY_PROVIDERS,
    notificationProvidersFactory,
} from '@infrastructure/notification/notification-providers.factory';

@Module({
    imports: [InfrastructureModule, AttendanceModule, AppointmentModule],
    controllers: [WaitlistController],
    providers: [
        WaitlistService,
        WaitlistOfferService,
        ...NOTIFICATION_PROVIDER_FACTORY_PROVIDERS,
        {
            provide: NOTIFICATION_PROVIDERS,
            useFactory: notificationProvidersFactory,
            inject: [EnvConfigService, ...NOTIFICATION_PROVIDER_FACTORY_PROVIDERS],
        },
    ],
})
export class WaitlistModule {}
