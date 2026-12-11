import {Inject, Injectable} from '@nestjs/common';
import {uuidv7} from 'uuidv7';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {ClinicalDocumentDto} from '@application/clinical-document/dtos';
import {documentPlainText} from '@application/clinical-document/pdf-builder/document-plain-text';
import {PdfBuilderService} from '@application/clinical-document/pdf-builder/pdf-builder.service';
import type {PdfBuildContext} from '@application/clinical-document/pdf-builder/pdf-builder.service';
import {
    AccessDeniedException,
    AccessDeniedReason,
    PreconditionException,
    ResourceNotFoundException,
} from '@domain/@shared/exceptions';
import {FileStorage, FilePaths} from '@domain/@shared/storage/file-storage';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {ClinicalDocumentTemplateRepository} from '@domain/clinical-document/clinical-document-template.repository';
import {ClinicalDocumentRepository} from '@domain/clinical-document/clinical-document.repository';
import {type ClinicalDocument, ClinicalDocumentId} from '@domain/clinical-document/entities';
import {EventDispatcher} from '@domain/event';
import {PatientRepository} from '@domain/patient/patient.repository';
import {
    formatCouncilRegistration,
    getProfessionProfile,
    recordConfidentialityFor,
} from '@domain/professional-profile/entities';
import type {Professional} from '@domain/professional/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {Record, RecordKind, RecordSource} from '@domain/record/entities';
import {RecordRepository} from '@domain/record/record.repository';

type GeneratePdfDto = {documentId: ClinicalDocumentId};

@Injectable()
export class GeneratePdfService implements ApplicationService<GeneratePdfDto, ClinicalDocumentDto> {
    constructor(
        private readonly clinicalDocumentRepository: ClinicalDocumentRepository,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly clinicalDocumentTemplateRepository: ClinicalDocumentTemplateRepository,
        private readonly clinicRepository: ClinicRepository,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly patientRepository: PatientRepository,
        private readonly recordRepository: RecordRepository,
        @Inject(FileStorage) private readonly fileStorage: FileStorage,
        private readonly pdfBuilderService: PdfBuilderService,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor, payload}: Command<GeneratePdfDto>): Promise<ClinicalDocumentDto> {
        const document = await this.clinicalDocumentRepository.findById(payload.documentId);

        if (!document) {
            throw new ResourceNotFoundException('Clinical document not found.', payload.documentId.toString());
        }

        assertEntityBelongsToClinic(document.clinicId, actor.clinicId);
        await this.patientAccessChecker.assertCanAccess(actor, document.patientId, 'write');

        if (document.isConfidential() && !document.createdByMemberId.equals(actor.clinicMemberId)) {
            throw new AccessDeniedException('Confidential document access denied.', AccessDeniedReason.NOT_ALLOWED);
        }

        const [template, clinic, professional, patient] = await Promise.all([
            this.clinicalDocumentTemplateRepository
                .findByClinicAndType(actor.clinicId, document.type)
                .then((t) => t ?? this.clinicalDocumentTemplateRepository.findDefaultByType(document.type)),
            this.clinicRepository.findById(actor.clinicId),
            this.professionalRepository.findById(document.responsibleProfessionalId),
            this.patientRepository.findById(document.patientId),
        ]);

        if (!clinic) {
            throw new ResourceNotFoundException('Clinic not found.', actor.clinicId.toString());
        }

        if (!professional) {
            throw new ResourceNotFoundException(
                'Professional not found.',
                document.responsibleProfessionalId.toString()
            );
        }

        if (!patient) {
            throw new ResourceNotFoundException('Patient not found.', document.patientId.toString());
        }

        // Nenhum documento sai sem conselho, número e UF do profissional (F21).
        const council = formatCouncilRegistration(professional);

        if (council === null) throw new PreconditionException('PROFESSIONAL_COUNCIL_REGISTRATION_REQUIRED');

        const profile = getProfessionProfile(professional.professionKind);
        const clinicMember = await this.clinicMemberRepository.findById(professional.clinicMemberId);

        const clinicAddress = [clinic.street, clinic.number, clinic.city, clinic.state].filter(Boolean).join(', ');

        const ctx: PdfBuildContext = {
            clinic: {
                name: clinic.name,
                address: clinicAddress || undefined,
                phone: clinic.phone?.toString() ?? undefined,
                email: clinic.email?.toString() ?? undefined,
                logoUrl: clinic.logoUrl ?? undefined,
                city: clinic.city ?? undefined,
            },
            professional: {
                name: clinicMember?.displayName ?? professional.registrationNumber ?? 'Profissional',
                council,
                profession: profile.label,
                registrationNumber: professional.registrationNumber ?? undefined,
                specialty: professional.specialty ?? undefined,
            },
            patient: {
                name: patient.name,
                documentId: patient.documentId?.toString() ?? undefined,
                birthDate: patient.birthDate?.toLocaleDateString('pt-BR') ?? undefined,
            },
            document,
            layoutJson: template?.layoutJson ?? {},
        };

        const buffer = await this.pdfBuilderService.generateBuffer(ctx);

        const fileId = uuidv7();
        const fileName = `${document.type.toLowerCase()}-${fileId}.pdf`;
        const filePath = FilePaths.final(fileName);
        const url = await this.fileStorage.storeBuffer(filePath, buffer, 'application/pdf');

        document.markGenerated(fileId, template?.id ?? null);
        await this.copyToRecord(document, professional);

        await this.clinicalDocumentRepository.saveWithGeneratedFile(document, {
            fileName,
            url,
            patientId: document.patientId,
            clinicId: document.clinicId,
            createdByMemberId: document.createdByMemberId,
            description: `Documento clínico: ${document.type}`,
        });

        this.eventDispatcher.dispatch(actor, document);

        return new ClinicalDocumentDto(document);
    }

    /**
     * Profissão com tipo "documento emitido" no prontuário (psicologia, Resolução CFP nº 01/2009)
     * guarda uma cópia do documento como registro, com o sigilo da profissão (F22).
     */
    private async copyToRecord(document: ClinicalDocument, professional: Professional): Promise<void> {
        const profile = getProfessionProfile(professional.professionKind);

        if (!profile.recordKinds.some((option) => option.kind === RecordKind.ISSUED_DOCUMENT)) return;

        const text = documentPlainText(document);
        const record = Record.create({
            clinicId: document.clinicId,
            patientId: document.patientId,
            createdByMemberId: professional.clinicMemberId,
            responsibleProfessionalId: professional.id,
            title: text.title,
            freeNotes: text.body,
            recordKind: RecordKind.ISSUED_DOCUMENT,
            confidentiality: recordConfidentialityFor(professional.professionKind),
            eventDate: new Date(),
            appointmentId: document.appointmentId,
            conductTags: [],
            files: [],
            source: RecordSource.MANUAL,
            wasHumanEdited: false,
            isLocked: false,
        });

        await this.recordRepository.save(record);
        document.linkRecord(record.id.toString());
    }
}
