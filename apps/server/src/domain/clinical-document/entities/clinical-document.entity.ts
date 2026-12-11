import {AggregateRoot, type AllEntityProps, type EntityProps, type EntityJson} from '@domain/@shared/entity';
import type {EntityProperties} from '@domain/@shared/entity/entity.types';
import {EntityId} from '@domain/@shared/entity/id';
import {PreconditionException} from '@domain/@shared/exceptions';
import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {ClinicalDocumentTemplateId} from '@domain/clinical-document/entities/clinical-document-template.entity';
import {ClinicalDocumentGeneratedEvent} from '@domain/clinical-document/events';
import type {PatientId} from '@domain/patient/entities';
import type {ProfessionalId} from '@domain/professional/entities';

export enum ClinicalDocumentType {
    PRESCRIPTION = 'PRESCRIPTION',
    PRESCRIPTION_SPECIAL = 'PRESCRIPTION_SPECIAL',
    MEDICAL_CERTIFICATE = 'MEDICAL_CERTIFICATE',
    REFERRAL = 'REFERRAL',
    EXAM_REQUEST = 'EXAM_REQUEST',
    // Psicologia — Resolução CFP nº 06/2019
    PSY_DECLARATION = 'PSY_DECLARATION',
    PSY_CERTIFICATE = 'PSY_CERTIFICATE',
    PSY_REPORT = 'PSY_REPORT',
    PSY_EXPERT_REPORT = 'PSY_EXPERT_REPORT',
    PSY_OPINION = 'PSY_OPINION',
    // Fisioterapia
    PHYSIO_REPORT = 'PHYSIO_REPORT',
    PHYSIO_CERTIFICATE = 'PHYSIO_CERTIFICATE',
}

/** Documentos psicológicos: só quem os criou lê, como o registro sigiloso (F22). */
const CONFIDENTIAL_DOCUMENT_TYPES: ReadonlySet<ClinicalDocumentType> = new Set([
    ClinicalDocumentType.PSY_DECLARATION,
    ClinicalDocumentType.PSY_CERTIFICATE,
    ClinicalDocumentType.PSY_REPORT,
    ClinicalDocumentType.PSY_EXPERT_REPORT,
    ClinicalDocumentType.PSY_OPINION,
]);

export function confidentialDocumentTypes(): ClinicalDocumentType[] {
    return [...CONFIDENTIAL_DOCUMENT_TYPES];
}

export function isConfidentialDocumentType(type: ClinicalDocumentType): boolean {
    return CONFIDENTIAL_DOCUMENT_TYPES.has(type);
}

export enum ClinicalDocumentStatus {
    DRAFT = 'DRAFT',
    GENERATED = 'GENERATED',
    CANCELLED = 'CANCELLED',
}

// ─── Content types ────────────────────────────────────────────────────────────

export type MedicationItem = {
    name: string;
    dosage: string;
    frequency: string;
    duration: string;
    instructions?: string;
};

export type PrescriptionContent = {
    medications: MedicationItem[];
    observations?: string;
};

export type MedicalCertificateContent = {
    reason: string;
    daysOff: number;
    startDate: string;
    cid?: string;
    observations?: string;
};

export type ReferralUrgency = 'ROUTINE' | 'PRIORITY' | 'URGENT';

export type ReferralContent = {
    specialty: string;
    reason: string;
    urgency: ReferralUrgency;
    observations?: string;
};

export type ExamItem = {
    name: string;
    code?: string;
    justification?: string;
};

export type ExamRequestContent = {
    exams: ExamItem[];
    observations?: string;
    priority?: string;
};

/** Declaração (CFP 06/2019, art. 9º): só informação objetiva do atendimento, sem sintoma ou diagnóstico. */
export type PsyDeclarationContent = {
    requester: string;
    purpose: string;
    attendance: string;
};

/** Atestado psicológico (art. 10): certifica a condição psicológica para a finalidade pedida. */
export type PsyCertificateContent = {
    requester: string;
    purpose: string;
    condition: string;
    daysOff?: number;
    startDate?: string;
    cid?: string;
};

/**
 * Relatório (art. 11), laudo (art. 13) e parecer (art. 14) psicológicos. O parecer não tem
 * procedimento; laudo e parecer exigem referências.
 */
export type PsyReportContent = {
    requester: string;
    purpose: string;
    demand: string;
    procedure?: string;
    analysis: string;
    conclusion: string;
    references?: string;
};

export type PhysioReportContent = {
    purpose: string;
    periodStart: string;
    periodEnd: string;
    sessions?: number;
    diagnosis: string;
    treatment: string;
    evolution: string;
    conclusion: string;
};

export type PhysioCertificateContent = {
    purpose: string;
    attendance: string;
};

export type ClinicalDocumentContent =
    | PrescriptionContent
    | MedicalCertificateContent
    | ReferralContent
    | ExamRequestContent
    | PsyDeclarationContent
    | PsyCertificateContent
    | PsyReportContent
    | PhysioReportContent
    | PhysioCertificateContent;

// ─── Entity ───────────────────────────────────────────────────────────────────

export type ClinicalDocumentProps = EntityProps<ClinicalDocument>;
export type CreateClinicalDocument = Nullish<Omit<AllEntityProps<ClinicalDocument>, EntityProperties | 'status'>>;

export class ClinicalDocument extends AggregateRoot<ClinicalDocumentId> {
    clinicId: ClinicId;
    patientId: PatientId;
    createdByMemberId: ClinicMemberId;
    responsibleProfessionalId: ProfessionalId;
    type: ClinicalDocumentType;
    templateId: ClinicalDocumentTemplateId | null;
    contentJson: Record<string, unknown>;
    fileId: string | null;
    generatedAt: Date | null;
    status: ClinicalDocumentStatus;
    appointmentId: AppointmentId | null;
    recordId: string | null;

    constructor(props: AllEntityProps<ClinicalDocument>) {
        super(props);
        this.clinicId = props.clinicId;
        this.patientId = props.patientId;
        this.createdByMemberId = props.createdByMemberId;
        this.responsibleProfessionalId = props.responsibleProfessionalId;
        this.type = props.type;
        this.templateId = props.templateId ?? null;
        this.contentJson = props.contentJson;
        this.fileId = props.fileId ?? null;
        this.generatedAt = props.generatedAt ?? null;
        this.status = props.status;
        this.appointmentId = props.appointmentId ?? null;
        this.recordId = props.recordId ?? null;
    }

    static create(props: CreateClinicalDocument): ClinicalDocument {
        const now = new Date();

        return new ClinicalDocument({
            ...props,
            id: ClinicalDocumentId.generate(),
            templateId: props.templateId ?? null,
            fileId: null,
            generatedAt: null,
            status: ClinicalDocumentStatus.DRAFT,
            appointmentId: props.appointmentId ?? null,
            recordId: props.recordId ?? null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    isConfidential(): boolean {
        return isConfidentialDocumentType(this.type);
    }

    linkRecord(recordId: string): void {
        this.recordId = recordId;
        this.updatedAt = new Date();
    }

    markGenerated(fileId: string, templateId: ClinicalDocumentTemplateId | null): void {
        if (this.status === ClinicalDocumentStatus.CANCELLED) {
            throw new PreconditionException('CLINICAL_DOCUMENT_CANCELLED');
        }

        if (this.status === ClinicalDocumentStatus.GENERATED) {
            throw new PreconditionException('CLINICAL_DOCUMENT_ALREADY_GENERATED');
        }

        const now = new Date();

        this.fileId = fileId;
        this.templateId = templateId;
        this.generatedAt = now;
        this.status = ClinicalDocumentStatus.GENERATED;
        this.updatedAt = now;
        this.addEvent(new ClinicalDocumentGeneratedEvent({document: this, timestamp: now}));
    }

    cancel(): void {
        if (this.status === ClinicalDocumentStatus.CANCELLED) {
            throw new PreconditionException('CLINICAL_DOCUMENT_ALREADY_CANCELLED');
        }

        const now = new Date();

        this.status = ClinicalDocumentStatus.CANCELLED;
        this.deletedAt = now;
        this.updatedAt = now;
    }

    toJSON(): EntityJson<ClinicalDocument> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            patientId: this.patientId.toJSON(),
            createdByMemberId: this.createdByMemberId.toJSON(),
            responsibleProfessionalId: this.responsibleProfessionalId.toJSON(),
            type: this.type,
            templateId: this.templateId?.toJSON() ?? null,
            contentJson: this.contentJson,
            fileId: this.fileId,
            generatedAt: this.generatedAt?.toJSON() ?? null,
            status: this.status,
            appointmentId: this.appointmentId?.toJSON() ?? null,
            recordId: this.recordId,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: this.deletedAt?.toJSON() ?? null,
        };
    }
}

export class ClinicalDocumentId extends EntityId<'ClinicalDocumentId'> {
    static from(value: string): ClinicalDocumentId {
        return new ClinicalDocumentId(value);
    }

    static generate(): ClinicalDocumentId {
        return new ClinicalDocumentId();
    }
}
