import {Global, Module} from '@nestjs/common';
import {AgentProposalMapper} from '@infrastructure/mappers/agent-proposal.mapper';
import {AiAgentProfileMapper} from '@infrastructure/mappers/ai-agent-profile.mapper';
import {AppointmentPaymentMapper} from '@infrastructure/mappers/appointment-payment.mapper';
import {AppointmentReminderEventMapper} from '@infrastructure/mappers/appointment-reminder-event.mapper';
import {AppointmentReminderMapper} from '@infrastructure/mappers/appointment-reminder.mapper';
import {AppointmentSeriesMapper} from '@infrastructure/mappers/appointment-series.mapper';
import {AppointmentMapper} from '@infrastructure/mappers/appointment.mapper';
import {CardMapper} from '@infrastructure/mappers/card.mapper';
import {CashierMapper} from '@infrastructure/mappers/cashier.mapper';
import {ClinicHolidayMapper} from '@infrastructure/mappers/clinic-holiday.mapper';
import {ClinicLicenseMapper} from '@infrastructure/mappers/clinic-license.mapper';
import {ClinicMemberMapper} from '@infrastructure/mappers/clinic-member.mapper';
import {ClinicPatientAccessMapper} from '@infrastructure/mappers/clinic-patient-access.mapper';
import {ClinicReminderConfigMapper} from '@infrastructure/mappers/clinic-reminder-config.mapper';
import {ClinicMapper} from '@infrastructure/mappers/clinic.mapper';
import {ClinicalChatInteractionLogMapper} from '@infrastructure/mappers/clinical-chat-interaction-log.mapper';
import {ClinicalDocumentTemplateMapper} from '@infrastructure/mappers/clinical-document-template.mapper';
import {ClinicalDocumentMapper} from '@infrastructure/mappers/clinical-document.mapper';
import {ClinicalProfileMapper} from '@infrastructure/mappers/clinical-profile.mapper';
import {DocumentPermissionMapper} from '@infrastructure/mappers/document-permission.mapper';
import {DraftEvolutionMapper} from '@infrastructure/mappers/draft-evolution.mapper';
import {EventMapper} from '@infrastructure/mappers/event.mapper';
import {FinancialAccountMapper} from '@infrastructure/mappers/financial-account.mapper';
import {FinancialCategoryMapper} from '@infrastructure/mappers/financial-category.mapper';
import {FinancialEntryMapper} from '@infrastructure/mappers/financial-entry.mapper';
import {FormFieldIndexMapper} from '@infrastructure/mappers/form-field-index.mapper';
import {FormTemplateVersionMapper} from '@infrastructure/mappers/form-template-version.mapper';
import {FormTemplateMapper} from '@infrastructure/mappers/form-template.mapper';
import {ImportedDocumentMapper} from '@infrastructure/mappers/imported-document.mapper';
import {InsuranceClaimMapper} from '@infrastructure/mappers/insurance-claim.mapper';
import {InsurancePlanMapper} from '@infrastructure/mappers/insurance-plan.mapper';
import {KnowledgeChunkMapper} from '@infrastructure/mappers/knowledge-chunk.mapper';
import {MemberBlockMapper} from '@infrastructure/mappers/member-block.mapper';
import {PackagePlanMapper} from '@infrastructure/mappers/package-plan.mapper';
import {PatientAlertMapper} from '@infrastructure/mappers/patient-alert.mapper';
import {PatientChatMessageMapper} from '@infrastructure/mappers/patient-chat-message.mapper';
import {PatientChatSessionMapper} from '@infrastructure/mappers/patient-chat-session.mapper';
import {PatientCommunicationPreferenceChangeMapper} from '@infrastructure/mappers/patient-communication-preference-change.mapper';
import {PatientContextChunkMapper} from '@infrastructure/mappers/patient-context-chunk.mapper';
import {PatientContextSnapshotMapper} from '@infrastructure/mappers/patient-context-snapshot.mapper';
import {PatientFormMapper} from '@infrastructure/mappers/patient-form.mapper';
import {PatientInsuranceEnrollmentMapper} from '@infrastructure/mappers/patient-insurance-enrollment.mapper';
import {PatientPackageCreditMapper} from '@infrastructure/mappers/patient-package-credit.mapper';
import {PatientPackageMapper} from '@infrastructure/mappers/patient-package.mapper';
import {PatientSubscriptionPlanMapper} from '@infrastructure/mappers/patient-subscription-plan.mapper';
import {PatientSubscriptionUsageMapper} from '@infrastructure/mappers/patient-subscription-usage.mapper';
import {PatientSubscriptionMapper} from '@infrastructure/mappers/patient-subscription.mapper';
import {PatientMapper} from '@infrastructure/mappers/patient.mapper';
import {PayoutMapper} from '@infrastructure/mappers/payout.mapper';
import {PersonMapper} from '@infrastructure/mappers/person.mapper';
import {ProfessionalAgendaAccessMapper} from '@infrastructure/mappers/professional-agenda-access.mapper';
import {ProfessionalMapper} from '@infrastructure/mappers/professional.mapper';
import {ReceptionTaskMapper} from '@infrastructure/mappers/reception-task.mapper';
import {RecordAmendmentMapper} from '@infrastructure/mappers/record-amendment.mapper';
import {RecordMapper} from '@infrastructure/mappers/record.mapper';
import {RoomMapper} from '@infrastructure/mappers/room.mapper';
import {WorkingHoursMapper} from '@infrastructure/mappers/working-hours.mapper';

const mappers = [
    // Tenancy
    ClinicMapper,
    ClinicMemberMapper,
    ClinicPatientAccessMapper,
    ProfessionalAgendaAccessMapper,
    DocumentPermissionMapper,
    // People
    PersonMapper,
    ProfessionalMapper,
    PatientMapper,
    InsurancePlanMapper,
    PatientInsuranceEnrollmentMapper,
    InsuranceClaimMapper,
    PackagePlanMapper,
    PatientPackageMapper,
    PatientPackageCreditMapper,
    PatientSubscriptionPlanMapper,
    PatientSubscriptionMapper,
    PatientSubscriptionUsageMapper,
    // Schedule
    AppointmentMapper,
    AppointmentPaymentMapper,
    FinancialAccountMapper,
    FinancialEntryMapper,
    CashierMapper,
    PayoutMapper,
    CardMapper,
    FinancialCategoryMapper,
    AppointmentReminderMapper,
    AppointmentReminderEventMapper,
    PatientCommunicationPreferenceChangeMapper,
    ClinicReminderConfigMapper,
    WorkingHoursMapper,
    MemberBlockMapper,
    RoomMapper,
    ReceptionTaskMapper,
    AppointmentSeriesMapper,
    ClinicHolidayMapper,
    ClinicLicenseMapper,
    // Clinical
    RecordMapper,
    RecordAmendmentMapper,
    ImportedDocumentMapper,
    DraftEvolutionMapper,
    ClinicalProfileMapper,
    PatientAlertMapper,
    ClinicalDocumentMapper,
    ClinicalDocumentTemplateMapper,
    // Forms
    FormTemplateMapper,
    FormTemplateVersionMapper,
    PatientFormMapper,
    FormFieldIndexMapper,
    // Clinical Chat & RAG
    AiAgentProfileMapper,
    PatientChatSessionMapper,
    PatientChatMessageMapper,
    PatientContextSnapshotMapper,
    PatientContextChunkMapper,
    ClinicalChatInteractionLogMapper,
    KnowledgeChunkMapper,
    // Agent Proposal
    AgentProposalMapper,
    // Misc
    EventMapper,
];

@Global()
@Module({
    providers: mappers,
    exports: mappers,
})
export class MapperModule {}
