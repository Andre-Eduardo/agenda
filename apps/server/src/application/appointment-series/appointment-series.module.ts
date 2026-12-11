import {Module} from '@nestjs/common';
import {AppointmentSeriesController} from '@application/appointment-series/controllers/appointment-series.controller';
import {AppointmentSeriesService} from '@application/appointment-series/services';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {ClinicPatientAccessModule} from '@application/clinic-patient-access/clinic-patient-access.module';
import {HolidayModule} from '@application/holiday/holiday.module';
import {ProfessionalAgendaAccessModule} from '@application/professional-agenda-access/professional-agenda-access.module';
import {Authorizer, createAuthorizer} from '@domain/auth/authorizer';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {UserRepository} from '@domain/user/user.repository';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule, ProfessionalAgendaAccessModule, ClinicPatientAccessModule, HolidayModule],
    controllers: [AppointmentSeriesController],
    providers: [
        AppointmentSeriesService,
        ResolveScheduledProcedureService,
        {
            provide: Authorizer,
            useFactory: createAuthorizer,
            inject: [UserRepository, ClinicMemberRepository, ClinicLicenseRepository, ClinicRepository],
        },
    ],
})
export class AppointmentSeriesModule {}
