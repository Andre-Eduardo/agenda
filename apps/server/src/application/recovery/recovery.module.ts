import {Module} from '@nestjs/common';
import {AttendanceModule} from '@application/attendance/attendance.module';
import {RecoveryController} from '@application/recovery/controllers';
import {RecoveryService} from '@application/recovery/services';
import {EnvConfigService} from '@infrastructure/config';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';
import {NOTIFICATION_PROVIDERS} from '@infrastructure/notification/notification-provider.token';
import {
    NOTIFICATION_PROVIDER_FACTORY_PROVIDERS,
    notificationProvidersFactory,
} from '@infrastructure/notification/notification-providers.factory';

@Module({
    imports: [InfrastructureModule, AttendanceModule],
    controllers: [RecoveryController],
    providers: [
        RecoveryService,
        ...NOTIFICATION_PROVIDER_FACTORY_PROVIDERS,
        {
            provide: NOTIFICATION_PROVIDERS,
            useFactory: notificationProvidersFactory,
            inject: [EnvConfigService, ...NOTIFICATION_PROVIDER_FACTORY_PROVIDERS],
        },
    ],
    exports: [RecoveryService],
})
export class RecoveryModule {}
