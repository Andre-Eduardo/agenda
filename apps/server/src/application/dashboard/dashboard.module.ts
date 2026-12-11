import {Module} from '@nestjs/common';
import {AttendanceModule} from '@application/attendance/attendance.module';
import {DashboardController} from '@application/dashboard/controllers/dashboard.controller';
import {TodayDashboardService} from '@application/dashboard/services';
import {Authorizer, createAuthorizer} from '@domain/auth/authorizer';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {UserRepository} from '@domain/user/user.repository';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule, AttendanceModule],
    controllers: [DashboardController],
    providers: [
        TodayDashboardService,
        {
            provide: Authorizer,
            useFactory: createAuthorizer,
            inject: [UserRepository, ClinicMemberRepository, ClinicLicenseRepository, ClinicRepository],
        },
    ],
})
export class DashboardModule {}
