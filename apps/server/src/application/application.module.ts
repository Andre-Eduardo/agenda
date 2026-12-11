import {MiddlewareConsumer, Module, NestModule, Provider} from '@nestjs/common';
import {APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE, Reflector} from '@nestjs/core';
import {AuthGuard} from '@application/@shared/auth';
import {RequestContextMiddleware} from '@application/@shared/auth/context';
import {ApiExceptionFilter, HttpExceptionFilter, ZodExceptionFilter} from '@application/@shared/exception/filter';
import {ExceptionLoggerInterceptor, RequestLoggerMiddleware} from '@application/@shared/logger/handlers';
import {InMemoryRateLimitStore, RateLimitGuard} from '@application/@shared/rate-limit';
import {RateLimitModule} from '@application/@shared/rate-limit/rate-limit.module';
import {ZodValidationPipe} from '@application/@shared/validation';
import {AgentModule} from '@application/agent/agent.module';
import {AppointmentPaymentModule} from '@application/appointment-payment/appointment-payment.module';
import {AppointmentReminderModule} from '@application/appointment-reminder/appointment-reminder.module';
import {AppointmentSeriesModule} from '@application/appointment-series/appointment-series.module';
import {AppointmentModule} from '@application/appointment/appointment.module';
import {AttendanceModule} from '@application/attendance/attendance.module';
import {AuditHttpInterceptor} from '@application/audit/audit-http.interceptor';
import {AuditModule} from '@application/audit/audit.module';
import {AuthModule} from '@application/auth/auth.module';
import {BillingModule} from '@application/billing/billing.module';
import {CashierModule} from '@application/cashier/cashier.module';
import {ClinicLicenseModule} from '@application/clinic-license/clinic-license.module';
import {ClinicMemberModule} from '@application/clinic-member/clinic-member.module';
import {ClinicPatientAccessModule} from '@application/clinic-patient-access/clinic-patient-access.module';
import {ClinicReminderConfigModule} from '@application/clinic-reminder-config/clinic-reminder-config.module';
import {ClinicReportModule} from '@application/clinic-report/clinic-report.module';
import {ClinicModule} from '@application/clinic/clinic.module';
import {ClinicalChatModule} from '@application/clinical-chat/clinical-chat.module';
import {ClinicalDocumentModule} from '@application/clinical-document/clinical-document.module';
import {ClinicalProfileModule} from '@application/clinical-profile/clinical-profile.module';
import {DashboardModule} from '@application/dashboard/dashboard.module';
import {DocumentPermissionModule} from '@application/document-permission/document-permission.module';
import {EventModule} from '@application/event/event.module';
import {FinancialAccountModule} from '@application/financial-account/financial-account.module';
import {FinancialEntryModule} from '@application/financial-entry/financial-entry.module';
import {FinancialReportModule} from '@application/financial-report/financial-report.module';
import {FormTemplateModule} from '@application/form-template/form-template.module';
import {HealthModule} from '@application/health/health.module';
import {HolidayModule} from '@application/holiday/holiday.module';
import {ImportedDocumentModule} from '@application/imported-document/imported-document.module';
import {InsuranceClaimModule} from '@application/insurance-claim/insurance-claim.module';
import {KnowledgeBaseModule} from '@application/knowledge-base/knowledge-base.module';
import {MemberBlockModule} from '@application/member-block/member-block.module';
import {NotificationWebhookModule} from '@application/notification-webhook/notification-webhook.module';
import {OnboardingModule} from '@application/onboarding/onboarding.module';
import {PackagePlanModule} from '@application/package-plan/package-plan.module';
import {PatientAlertModule} from '@application/patient-alert/patient-alert.module';
import {PatientCallModule} from '@application/patient-call/patient-call.module';
import {PatientCommunicationPreferenceModule} from '@application/patient-communication-preference/patient-communication-preference.module';
import {PatientFormModule} from '@application/patient-form/patient-form.module';
import {PatientInsuranceEnrollmentModule} from '@application/patient-insurance-enrollment/patient-insurance-enrollment.module';
import {PatientPackageModule} from '@application/patient-package/patient-package.module';
import {PatientSubscriptionPlanModule} from '@application/patient-subscription-plan/patient-subscription-plan.module';
import {PatientSubscriptionModule} from '@application/patient-subscription/patient-subscription.module';
import {PatientModule} from '@application/patient/patient.module';
import {PaymentModule} from '@application/payment/payment.module';
import {PayoutModule} from '@application/payout/payout.module';
import {ProcedureModule} from '@application/procedure/procedure.module';
import {ProfessionalAgendaAccessModule} from '@application/professional-agenda-access/professional-agenda-access.module';
import {ProfessionalProfileModule} from '@application/professional-profile/professional-profile.module';
import {ProfessionalModule} from '@application/professional/professional.module';
import {ReceptionTaskModule} from '@application/reception-task/reception-task.module';
import {RecordModule} from '@application/record/record.module';
import {RecoveryModule} from '@application/recovery/recovery.module';
import {RoomModule} from '@application/room/room.module';
import {SubscriptionModule} from '@application/subscription/subscription.module';
import {SupportAccessModule} from '@application/support-access/support-access.module';
import {UploadModule} from '@application/upload/upload.module';
import {UserModule} from '@application/user/user.module';
import {WaitlistModule} from '@application/waitlist/waitlist.module';
import {WhatsAppConfigModule} from '@application/whatsapp-config/whatsapp-config.module';
import {WorkingHoursModule} from '@application/working-hours/working-hours.module';
import {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {createAuthorizer} from '@domain/auth/authorizer';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {TokenProvider} from '@domain/user/token';
import {UserRepository} from '@domain/user/user.repository';
import {EnvConfigService} from '@infrastructure/config';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

const exceptionFilters: Provider[] = [
    {
        provide: APP_FILTER,
        useClass: ApiExceptionFilter,
    },
    {
        provide: APP_FILTER,
        useClass: HttpExceptionFilter,
    },
    {
        provide: APP_FILTER,
        useClass: ZodExceptionFilter,
    },
];

const pipes: Provider[] = [
    {
        provide: APP_PIPE,
        useValue: new ZodValidationPipe(),
    },
];

const interceptors: Provider[] = [
    {
        provide: APP_INTERCEPTOR,
        useClass: AuditHttpInterceptor,
    },
    {
        provide: APP_INTERCEPTOR,
        useClass: ExceptionLoggerInterceptor,
    },
];

const guards: Provider[] = [
    // Must stay first: throttles brute force on public auth routes before any other work.
    {
        provide: APP_GUARD,
        useFactory: (configService: EnvConfigService, store: InMemoryRateLimitStore) =>
            new RateLimitGuard(new Reflector(), configService.http.rateLimitEnabled, store),
        inject: [EnvConfigService, InMemoryRateLimitStore],
    },
    {
        provide: APP_GUARD,
        useFactory: (
            configService: EnvConfigService,
            tokenProvider: TokenProvider,
            userRepository: UserRepository,
            clinicMemberRepository: ClinicMemberRepository,
            auditLogRepository: AuditLogRepository,
            clinicLicenseRepository: ClinicLicenseRepository,
            clinicRepository: ClinicRepository,
            sessions: UserSessionRepository
        ) =>
            new AuthGuard(
                configService.auth.cookieName,
                configService.clinicMember.cookieName,
                tokenProvider,
                createAuthorizer(userRepository, clinicMemberRepository, clinicLicenseRepository, clinicRepository),
                new Reflector(),
                clinicMemberRepository,
                sessions,
                auditLogRepository,
                userRepository
            ),
        inject: [
            EnvConfigService,
            TokenProvider,
            UserRepository,
            ClinicMemberRepository,
            AuditLogRepository,
            ClinicLicenseRepository,
            ClinicRepository,
            UserSessionRepository,
        ],
    },
];

@Module({
    imports: [
        InfrastructureModule,
        HealthModule,
        AuditModule,
        EventModule,
        AuthModule,
        RateLimitModule,
        ClinicModule,
        ClinicMemberModule,
        ClinicLicenseModule,
        SupportAccessModule,
        ClinicPatientAccessModule,
        ProfessionalAgendaAccessModule,
        DocumentPermissionModule,
        UserModule,
        OnboardingModule,
        ProfessionalModule,
        ProfessionalProfileModule,
        PatientModule,
        PatientCallModule,
        AttendanceModule,
        ReceptionTaskModule,
        HolidayModule,
        DashboardModule,
        RecoveryModule,
        WaitlistModule,
        AppointmentSeriesModule,
        AppointmentModule,
        ProcedureModule,
        AppointmentReminderModule,
        NotificationWebhookModule,
        ClinicReminderConfigModule,
        RecordModule,
        ClinicalProfileModule,
        PatientAlertModule,
        PatientCommunicationPreferenceModule,
        UploadModule,
        FormTemplateModule,
        PatientFormModule,
        ClinicalChatModule,
        KnowledgeBaseModule,
        AgentModule,
        ImportedDocumentModule,
        ClinicalDocumentModule,
        SubscriptionModule,
        BillingModule,
        PaymentModule,
        AppointmentPaymentModule,
        PatientInsuranceEnrollmentModule,
        InsuranceClaimModule,
        PackagePlanModule,
        PatientPackageModule,
        PatientSubscriptionPlanModule,
        PatientSubscriptionModule,
        FinancialReportModule,
        ClinicReportModule,
        WorkingHoursModule,
        MemberBlockModule,
        RoomModule,
        FinancialAccountModule,
        CashierModule,
        FinancialEntryModule,
        PayoutModule,
        WhatsAppConfigModule,
    ],
    providers: [...exceptionFilters, ...pipes, ...interceptors, ...guards],
})
export class ApplicationModule implements NestModule {
    configure(consumer: MiddlewareConsumer): void {
        consumer.apply(RequestLoggerMiddleware, RequestContextMiddleware).forRoutes('*');
    }
}
