import {Module, Provider} from '@nestjs/common';
import {ClinicalCipher} from '@domain/@shared/crypto/clinical-cipher';
import {AtomicExecutor} from '@domain/@shared/repository';
import {AgentProposalRepository} from '@domain/agent-proposal/agent-proposal.repository';
import {AppointmentPaymentRepository} from '@domain/appointment-payment/appointment-payment.repository';
import {AppointmentReminderEventRepository} from '@domain/appointment-reminder/appointment-reminder-event.repository';
import {AppointmentReminderRepository} from '@domain/appointment-reminder/appointment-reminder.repository';
import {AppointmentSeriesRepository} from '@domain/appointment-series/appointment-series.repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {AttendanceRepository} from '@domain/attendance/attendance.repository';
import {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {CashierRepository} from '@domain/cashier/cashier.repository';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicPatientAccessRepository} from '@domain/clinic-patient-access/clinic-patient-access.repository';
import {ClinicReminderConfigRepository} from '@domain/clinic-reminder-config/clinic-reminder-config.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {AiAgentProfileRepository} from '@domain/clinical-chat/ai-agent-profile.repository';
import {ClinicalChatInteractionLogRepository} from '@domain/clinical-chat/clinical-chat-interaction-log.repository';
import {PatientChatMessageRepository} from '@domain/clinical-chat/patient-chat-message.repository';
import {PatientChatSessionRepository} from '@domain/clinical-chat/patient-chat-session.repository';
import {PatientContextChunkRepository} from '@domain/clinical-chat/patient-context-chunk.repository';
import {PatientContextSnapshotRepository} from '@domain/clinical-chat/patient-context-snapshot.repository';
import {ClinicalDocumentTemplateRepository} from '@domain/clinical-document/clinical-document-template.repository';
import {ClinicalDocumentRepository} from '@domain/clinical-document/clinical-document.repository';
import {ClinicalProfileRepository} from '@domain/clinical-profile/clinical-profile.repository';
import {DashboardRepository} from '@domain/dashboard/dashboard.repository';
import {DocumentPermissionRepository} from '@domain/document-permission/document-permission.repository';
import {DraftEvolutionRepository} from '@domain/draft-evolution/draft-evolution.repository';
import {EventRepository} from '@domain/event/event.repository';
import {UploadFileRepository} from '@domain/file/upload-file.repository';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import {CardRepository} from '@domain/financial-entry/card.repository';
import {FinancialCategoryRepository} from '@domain/financial-entry/financial-category.repository';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FormFieldIndexRepository} from '@domain/form-field-index/form-field-index.repository';
import {FormTemplateVersionRepository} from '@domain/form-template-version/form-template-version.repository';
import {FormTemplateRepository} from '@domain/form-template/form-template.repository';
import {ClinicHolidayRepository} from '@domain/holiday/clinic-holiday.repository';
import {InsuranceClaimRepository} from '@domain/insurance-claim/insurance-claim.repository';
import {InsurancePlanRepository} from '@domain/insurance-plan/insurance-plan.repository';
import {KnowledgeChunkRepository} from '@domain/knowledge-base/knowledge-chunk.repository';
import {PackagePlanRepository} from '@domain/package-plan/package-plan.repository';
import {PatientAlertRepository} from '@domain/patient-alert/patient-alert.repository';
import {PatientCallRepository} from '@domain/patient-call/patient-call.repository';
import {PatientCommunicationPreferenceRepository} from '@domain/patient-communication-preference/patient-communication-preference.repository';
import {PatientFormRepository} from '@domain/patient-form/patient-form.repository';
import {PatientInsuranceEnrollmentRepository} from '@domain/patient-insurance-enrollment/patient-insurance-enrollment.repository';
import {PatientPackageCreditRepository} from '@domain/patient-package/patient-package-credit.repository';
import {PatientPackageRepository} from '@domain/patient-package/patient-package.repository';
import {PatientSubscriptionPlanRepository} from '@domain/patient-subscription-plan/patient-subscription-plan.repository';
import {PatientSubscriptionUsageRepository} from '@domain/patient-subscription/patient-subscription-usage.repository';
import {PatientSubscriptionRepository} from '@domain/patient-subscription/patient-subscription.repository';
import {PatientRepository} from '@domain/patient/patient.repository';
import {PayoutRepository} from '@domain/payout/payout.repository';
import {PersonRepository} from '@domain/person/person.repository';
import {ProcedureRepository} from '@domain/procedure/procedure.repository';
import {ProfessionalAgendaAccessRepository} from '@domain/professional-agenda-access/professional-agenda-access.repository';
import {MemberBlockRepository} from '@domain/professional/member-block.repository';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {WorkingHoursRepository} from '@domain/professional/working-hours.repository';
import {ReceptionTaskRepository} from '@domain/reception-task/reception-task.repository';
import {ImportedDocumentRepository} from '@domain/record/imported-document.repository';
import {RecordAmendmentRepository} from '@domain/record/record-amendment.repository';
import {RecordRepository} from '@domain/record/record.repository';
import {RecoveryRepository} from '@domain/recovery/recovery.repository';
import {RoomRepository} from '@domain/room/room.repository';
import {UserRepository} from '@domain/user/user.repository';
import {WaitlistRepository} from '@domain/waitlist/waitlist.repository';
import {ConfigModule, EnvConfigService} from '@infrastructure/config';
import {AesGcmClinicalCipher} from '@infrastructure/crypto/aes-gcm-clinical.cipher';
import {ClinicDataKeyStore} from '@infrastructure/crypto/clinic-data-key.store';
import {buildKeyring} from '@infrastructure/crypto/keyring';
import {MapperModule} from '@infrastructure/mappers';
import {AgentProposalPrismaRepository} from '@infrastructure/repository/agent-proposal.prisma.repository';
import {AiAgentProfilePrismaRepository} from '@infrastructure/repository/ai-agent-profile.prisma.repository';
import {AppointmentPaymentPrismaRepository} from '@infrastructure/repository/appointment-payment.prisma.repository';
import {AppointmentReminderEventPrismaRepository} from '@infrastructure/repository/appointment-reminder-event.prisma.repository';
import {AppointmentReminderPrismaRepository} from '@infrastructure/repository/appointment-reminder.prisma.repository';
import {AppointmentSeriesPrismaRepository} from '@infrastructure/repository/appointment-series.prisma.repository';
import {AppointmentPrismaRepository} from '@infrastructure/repository/appointment.prisma.repository';
import {AttendancePrismaRepository} from '@infrastructure/repository/attendance.prisma.repository';
import {AuditLogPrismaRepository} from '@infrastructure/repository/audit-log.prisma.repository';
import {CardPrismaRepository} from '@infrastructure/repository/card.prisma.repository';
import {CashierPrismaRepository} from '@infrastructure/repository/cashier.prisma.repository';
import {ClinicHolidayPrismaRepository} from '@infrastructure/repository/clinic-holiday.prisma.repository';
import {ClinicLicensePrismaRepository} from '@infrastructure/repository/clinic-license.prisma.repository';
import {ClinicMemberPrismaRepository} from '@infrastructure/repository/clinic-member.prisma.repository';
import {ClinicPatientAccessPrismaRepository} from '@infrastructure/repository/clinic-patient-access.prisma.repository';
import {ClinicReminderConfigPrismaRepository} from '@infrastructure/repository/clinic-reminder-config.prisma.repository';
import {ClinicPrismaRepository} from '@infrastructure/repository/clinic.prisma.repository';
import {ClinicalChatInteractionLogPrismaRepository} from '@infrastructure/repository/clinical-chat-interaction-log.prisma.repository';
import {ClinicalDocumentTemplatePrismaRepository} from '@infrastructure/repository/clinical-document-template.prisma.repository';
import {ClinicalDocumentPrismaRepository} from '@infrastructure/repository/clinical-document.prisma.repository';
import {ClinicalProfilePrismaRepository} from '@infrastructure/repository/clinical-profile.prisma.repository';
import {DashboardPrismaRepository} from '@infrastructure/repository/dashboard.prisma.repository';
import {DocumentPermissionPrismaRepository} from '@infrastructure/repository/document-permission.prisma.repository';
import {DraftEvolutionPrismaRepository} from '@infrastructure/repository/draft-evolution.prisma.repository';
import {EventPrismaRepository} from '@infrastructure/repository/event.prisma.repository';
import {FinancialAccountPrismaRepository} from '@infrastructure/repository/financial-account.prisma.repository';
import {FinancialCategoryPrismaRepository} from '@infrastructure/repository/financial-category.prisma.repository';
import {FinancialEntryPrismaRepository} from '@infrastructure/repository/financial-entry.prisma.repository';
import {FormFieldIndexPrismaRepository} from '@infrastructure/repository/form-field-index.prisma.repository';
import {FormTemplateVersionPrismaRepository} from '@infrastructure/repository/form-template-version.prisma.repository';
import {FormTemplatePrismaRepository} from '@infrastructure/repository/form-template.prisma.repository';
import {ImportedDocumentPrismaRepository} from '@infrastructure/repository/imported-document.prisma.repository';
import {InsuranceClaimPrismaRepository} from '@infrastructure/repository/insurance-claim.prisma.repository';
import {InsurancePlanPrismaRepository} from '@infrastructure/repository/insurance-plan.prisma.repository';
import {KnowledgeChunkPrismaRepository} from '@infrastructure/repository/knowledge-chunk.prisma.repository';
import {MemberBlockPrismaRepository} from '@infrastructure/repository/member-block.prisma.repository';
import {PackagePlanPrismaRepository} from '@infrastructure/repository/package-plan.prisma.repository';
import {PatientAlertPrismaRepository} from '@infrastructure/repository/patient-alert.prisma.repository';
import {PatientCallPrismaRepository} from '@infrastructure/repository/patient-call.prisma.repository';
import {PatientChatMessagePrismaRepository} from '@infrastructure/repository/patient-chat-message.prisma.repository';
import {PatientChatSessionPrismaRepository} from '@infrastructure/repository/patient-chat-session.prisma.repository';
import {PatientCommunicationPreferencePrismaRepository} from '@infrastructure/repository/patient-communication-preference.prisma.repository';
import {PatientContextChunkPrismaRepository} from '@infrastructure/repository/patient-context-chunk.prisma.repository';
import {PatientContextSnapshotPrismaRepository} from '@infrastructure/repository/patient-context-snapshot.prisma.repository';
import {PatientFormPrismaRepository} from '@infrastructure/repository/patient-form.prisma.repository';
import {PatientInsuranceEnrollmentPrismaRepository} from '@infrastructure/repository/patient-insurance-enrollment.prisma.repository';
import {PatientPackageCreditPrismaRepository} from '@infrastructure/repository/patient-package-credit.prisma.repository';
import {PatientPackagePrismaRepository} from '@infrastructure/repository/patient-package.prisma.repository';
import {PatientSubscriptionPlanPrismaRepository} from '@infrastructure/repository/patient-subscription-plan.prisma.repository';
import {PatientSubscriptionUsagePrismaRepository} from '@infrastructure/repository/patient-subscription-usage.prisma.repository';
import {PatientSubscriptionPrismaRepository} from '@infrastructure/repository/patient-subscription.prisma.repository';
import {PatientPrismaRepository} from '@infrastructure/repository/patient.prisma.repository';
import {PayoutPrismaRepository} from '@infrastructure/repository/payout.prisma.repository';
import {PersonPrismaRepository} from '@infrastructure/repository/person.prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';
import {ProcedurePrismaRepository} from '@infrastructure/repository/procedure.prisma.repository';
import {ProfessionalAgendaAccessPrismaRepository} from '@infrastructure/repository/professional-agenda-access.prisma.repository';
import {ProfessionalPrismaRepository} from '@infrastructure/repository/professional.prisma.repository';
import {ReceptionTaskPrismaRepository} from '@infrastructure/repository/reception-task.prisma.repository';
import {RecordAmendmentPrismaRepository} from '@infrastructure/repository/record-amendment.prisma.repository';
import {RecordPrismaRepository} from '@infrastructure/repository/record.prisma.repository';
import {RecoveryPrismaRepository} from '@infrastructure/repository/recovery.prisma.repository';
import {RoomPrismaRepository} from '@infrastructure/repository/room.prisma.repository';
import {UploadFilePrismaRepository} from '@infrastructure/repository/upload-file.prisma.repository';
import {UserSessionPrismaRepository} from '@infrastructure/repository/user-session.prisma.repository';
import {UserPrismaRepository} from '@infrastructure/repository/user.prisma.repository';
import {WaitlistPrismaRepository} from '@infrastructure/repository/waitlist.prisma.repository';
import {WorkingHoursPrismaRepository} from '@infrastructure/repository/working-hours.prisma.repository';
import {PrismaService} from '.';

const repositories: Provider[] = [
    {provide: AuditLogRepository, useClass: AuditLogPrismaRepository},
    // Tenancy
    {provide: ClinicRepository, useClass: ClinicPrismaRepository},
    {provide: ClinicMemberRepository, useClass: ClinicMemberPrismaRepository},
    {provide: ClinicPatientAccessRepository, useClass: ClinicPatientAccessPrismaRepository},
    {provide: ProfessionalAgendaAccessRepository, useClass: ProfessionalAgendaAccessPrismaRepository},
    {provide: DocumentPermissionRepository, useClass: DocumentPermissionPrismaRepository},
    // Misc
    {provide: EventRepository, useClass: EventPrismaRepository},
    {provide: UserRepository, useClass: UserPrismaRepository},
    {provide: UserSessionRepository, useClass: UserSessionPrismaRepository},
    {provide: PersonRepository, useClass: PersonPrismaRepository},
    // People
    {provide: ProfessionalRepository, useClass: ProfessionalPrismaRepository},
    {provide: PatientRepository, useClass: PatientPrismaRepository},
    {provide: InsurancePlanRepository, useClass: InsurancePlanPrismaRepository},
    {provide: PatientInsuranceEnrollmentRepository, useClass: PatientInsuranceEnrollmentPrismaRepository},
    {provide: InsuranceClaimRepository, useClass: InsuranceClaimPrismaRepository},
    {provide: PackagePlanRepository, useClass: PackagePlanPrismaRepository},
    {provide: PatientPackageRepository, useClass: PatientPackagePrismaRepository},
    {provide: PatientPackageCreditRepository, useClass: PatientPackageCreditPrismaRepository},
    {provide: PatientSubscriptionPlanRepository, useClass: PatientSubscriptionPlanPrismaRepository},
    {provide: PatientSubscriptionRepository, useClass: PatientSubscriptionPrismaRepository},
    {provide: PatientSubscriptionUsageRepository, useClass: PatientSubscriptionUsagePrismaRepository},
    // Schedule
    {provide: AppointmentRepository, useClass: AppointmentPrismaRepository},
    {provide: PatientCallRepository, useClass: PatientCallPrismaRepository},
    {provide: AttendanceRepository, useClass: AttendancePrismaRepository},
    {provide: ProcedureRepository, useClass: ProcedurePrismaRepository},
    {provide: AppointmentPaymentRepository, useClass: AppointmentPaymentPrismaRepository},
    {provide: FinancialAccountRepository, useClass: FinancialAccountPrismaRepository},
    {provide: FinancialEntryRepository, useClass: FinancialEntryPrismaRepository},
    {provide: CashierRepository, useClass: CashierPrismaRepository},
    {provide: PayoutRepository, useClass: PayoutPrismaRepository},
    {provide: CardRepository, useClass: CardPrismaRepository},
    {provide: FinancialCategoryRepository, useClass: FinancialCategoryPrismaRepository},
    {provide: AppointmentReminderRepository, useClass: AppointmentReminderPrismaRepository},
    {provide: AppointmentReminderEventRepository, useClass: AppointmentReminderEventPrismaRepository},
    {
        provide: PatientCommunicationPreferenceRepository,
        useClass: PatientCommunicationPreferencePrismaRepository,
    },
    {provide: ClinicReminderConfigRepository, useClass: ClinicReminderConfigPrismaRepository},
    {provide: WorkingHoursRepository, useClass: WorkingHoursPrismaRepository},
    {provide: MemberBlockRepository, useClass: MemberBlockPrismaRepository},
    {provide: RoomRepository, useClass: RoomPrismaRepository},
    {provide: ReceptionTaskRepository, useClass: ReceptionTaskPrismaRepository},
    {provide: AppointmentSeriesRepository, useClass: AppointmentSeriesPrismaRepository},
    {provide: ClinicHolidayRepository, useClass: ClinicHolidayPrismaRepository},
    {provide: DashboardRepository, useClass: DashboardPrismaRepository},
    {provide: RecoveryRepository, useClass: RecoveryPrismaRepository},
    {provide: WaitlistRepository, useClass: WaitlistPrismaRepository},
    {provide: ClinicLicenseRepository, useClass: ClinicLicensePrismaRepository},
    // Clinical
    {provide: RecordRepository, useClass: RecordPrismaRepository},
    {provide: RecordAmendmentRepository, useClass: RecordAmendmentPrismaRepository},
    {provide: ImportedDocumentRepository, useClass: ImportedDocumentPrismaRepository},
    {provide: DraftEvolutionRepository, useClass: DraftEvolutionPrismaRepository},
    {provide: UploadFileRepository, useClass: UploadFilePrismaRepository},
    {provide: ClinicalProfileRepository, useClass: ClinicalProfilePrismaRepository},
    {provide: PatientAlertRepository, useClass: PatientAlertPrismaRepository},
    // Forms
    {provide: FormTemplateRepository, useClass: FormTemplatePrismaRepository},
    {provide: FormTemplateVersionRepository, useClass: FormTemplateVersionPrismaRepository},
    {provide: PatientFormRepository, useClass: PatientFormPrismaRepository},
    {provide: FormFieldIndexRepository, useClass: FormFieldIndexPrismaRepository},
    // Clinical Chat & RAG
    {provide: AiAgentProfileRepository, useClass: AiAgentProfilePrismaRepository},
    {provide: PatientChatSessionRepository, useClass: PatientChatSessionPrismaRepository},
    {provide: PatientChatMessageRepository, useClass: PatientChatMessagePrismaRepository},
    {provide: PatientContextSnapshotRepository, useClass: PatientContextSnapshotPrismaRepository},
    {provide: PatientContextChunkRepository, useClass: PatientContextChunkPrismaRepository},
    {
        provide: ClinicalChatInteractionLogRepository,
        useClass: ClinicalChatInteractionLogPrismaRepository,
    },
    // Knowledge Base
    {provide: KnowledgeChunkRepository, useClass: KnowledgeChunkPrismaRepository},
    // Agent Proposal
    {provide: AgentProposalRepository, useClass: AgentProposalPrismaRepository},
    // Clinical Documents
    {provide: ClinicalDocumentRepository, useClass: ClinicalDocumentPrismaRepository},
    {
        provide: ClinicalDocumentTemplateRepository,
        useClass: ClinicalDocumentTemplatePrismaRepository,
    },
];

const crypto: Provider[] = [
    {
        provide: ClinicDataKeyStore,
        useFactory: (prisma: PrismaService, env: EnvConfigService) =>
            new ClinicDataKeyStore(prisma, buildKeyring(env.clinicalData)),
        inject: [PrismaService, EnvConfigService],
    },
    {
        provide: ClinicalCipher,
        useFactory: (keys: ClinicDataKeyStore) => new AesGcmClinicalCipher(keys),
        inject: [ClinicDataKeyStore],
    },
];

@Module({
    imports: [MapperModule, ConfigModule],
    providers: [
        PrismaService,
        PrismaProvider,
        {provide: AtomicExecutor, useExisting: PrismaProvider},
        ...crypto,
        ...repositories,
    ],
    exports: [PrismaProvider, AtomicExecutor, ClinicalCipher, ...repositories],
})
export class RepositoryModule {}
