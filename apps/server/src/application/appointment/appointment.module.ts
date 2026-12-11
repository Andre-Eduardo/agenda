import {Module} from '@nestjs/common';
import {AppointmentController} from '@application/appointment/controllers/appointment.controller';
import {
    AppointmentFollowUpService,
    CallAppointmentService,
    CancelAppointmentService,
    CheckinAppointmentService,
    CompleteAppointmentService,
    ConfirmAppointmentService,
    CreateAppointmentService,
    DeleteAppointmentService,
    GetAppointmentService,
    ListAppointmentStatusTransitionsService,
    MarkNoShowAppointmentService,
    SearchAppointmentsService,
    UpdateAppointmentService,
} from '@application/appointment/services';
import {AppointmentScheduleService} from '@application/appointment/services/appointment-schedule.service';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {AttendanceModule} from '@application/attendance/attendance.module';
import {ClinicPatientAccessModule} from '@application/clinic-patient-access/clinic-patient-access.module';
import {HolidayModule} from '@application/holiday/holiday.module';
import {ProfessionalAgendaAccessModule} from '@application/professional-agenda-access/professional-agenda-access.module';
import {GetRecordService} from '@application/record/services';
import {Authorizer, createAuthorizer} from '@domain/auth/authorizer';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {UserRepository} from '@domain/user/user.repository';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [
        InfrastructureModule,
        AttendanceModule,
        ProfessionalAgendaAccessModule,
        ClinicPatientAccessModule,
        HolidayModule,
    ],
    controllers: [AppointmentController],
    providers: [
        AppointmentFollowUpService,
        GetRecordService,
        CallAppointmentService,
        CancelAppointmentService,
        CheckinAppointmentService,
        CompleteAppointmentService,
        ConfirmAppointmentService,
        CreateAppointmentService,
        ResolveScheduledProcedureService,
        AppointmentScheduleService,
        GetAppointmentService,
        ListAppointmentStatusTransitionsService,
        MarkNoShowAppointmentService,
        SearchAppointmentsService,
        UpdateAppointmentService,
        DeleteAppointmentService,
        {
            provide: Authorizer,
            useFactory: createAuthorizer,
            inject: [UserRepository, ClinicMemberRepository, ClinicLicenseRepository, ClinicRepository],
        },
    ],
    exports: [CreateAppointmentService],
})
export class AppointmentModule {}
