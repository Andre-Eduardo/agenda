import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {CreateRecordDto, RecordDto} from '@application/record/dtos';
import {InvalidInputException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {EventDispatcher} from '@domain/event';
import {PatientRepository} from '@domain/patient/patient.repository';
import {getProfessionProfile, recordConfidentialityFor} from '@domain/professional-profile/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {File, FileId, Record, ImportedDocumentId, RecordConfidentiality, RecordSource} from '@domain/record/entities';
import {ImportedDocumentRepository} from '@domain/record/imported-document.repository';
import {RecordRepository} from '@domain/record/record.repository';

@Injectable()
export class CreateRecordService implements ApplicationService<CreateRecordDto, RecordDto> {
    constructor(
        private readonly recordRepository: RecordRepository,
        private readonly patientRepository: PatientRepository,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly appointmentRepository: AppointmentRepository,
        private readonly importedDocumentRepository: ImportedDocumentRepository,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor, payload}: Command<CreateRecordDto>): Promise<RecordDto> {
        const patient = await this.patientRepository.findById(payload.patientId);

        if (patient === null) {
            throw new ResourceNotFoundException('Patient not found.', payload.patientId.toString());
        }

        assertEntityBelongsToClinic(patient.clinicId, actor.clinicId);
        await this.patientAccessChecker.assertCanAccess(actor, payload.patientId, 'write');

        const {appointmentId, responsibleProfessionalId} = payload;
        const appointment = appointmentId ? await this.appointmentRepository.findById(appointmentId) : null;

        if (appointmentId) {
            if (!appointment) throw new ResourceNotFoundException('Appointment not found.', appointmentId.toString());

            assertEntityBelongsToClinic(appointment.clinicId, actor.clinicId);

            if (!appointment.patientId.equals(payload.patientId)) {
                throw new ResourceNotFoundException(
                    'Appointment does not belong to patient.',
                    appointmentId.toString()
                );
            }
        }

        const professional = responsibleProfessionalId
            ? await this.professionalRepository.findById(responsibleProfessionalId)
            : appointment && (await this.professionalRepository.findByClinicMemberId(appointment.attendedByMemberId));

        if (professional === null) {
            throw new ResourceNotFoundException('Professional not found.', responsibleProfessionalId?.toString());
        }

        const member = await this.clinicMemberRepository.findById(professional.clinicMemberId);

        if (member === null || !member.isActive) {
            throw new ResourceNotFoundException('Clinic member not found.', professional.clinicMemberId.toString());
        }

        assertEntityBelongsToClinic(member.clinicId, actor.clinicId);

        if (payload.importedDocumentId) {
            const importedDocument = await this.importedDocumentRepository.findById(
                ImportedDocumentId.from(payload.importedDocumentId)
            );

            if (importedDocument === null)
                throw new ResourceNotFoundException('Imported document not found.', payload.importedDocumentId);
            assertEntityBelongsToClinic(importedDocument.clinicId, actor.clinicId);

            if (!importedDocument.patientId.equals(payload.patientId)) {
                throw new ResourceNotFoundException(
                    'Imported document does not belong to patient.',
                    payload.importedDocumentId
                );
            }
        }

        const profile = getProfessionProfile(professional.professionKind);

        if (payload.recordKind && !profile.recordKinds.some((option) => option.kind === payload.recordKind)) {
            throw new InvalidInputException('RECORD_KIND_NOT_ALLOWED_FOR_PROFESSION');
        }

        // A profissão sigilosa (psicologia) sempre cria AUTHOR_ONLY; os demais podem optar pelo sigilo.
        const confidentiality =
            recordConfidentialityFor(professional.professionKind) === RecordConfidentiality.AUTHOR_ONLY
                ? RecordConfidentiality.AUTHOR_ONLY
                : (payload.confidentiality ?? RecordConfidentiality.STANDARD);

        const now = new Date();

        const record = Record.create({
            clinicId: actor.clinicId,
            createdByMemberId: actor.clinicMemberId,
            responsibleProfessionalId: professional.id,
            patientId: payload.patientId,
            description: payload.description ?? null,
            templateType: payload.templateType ?? null,
            title: payload.title ?? null,
            attendanceType: payload.attendanceType ?? null,
            recordKind: payload.recordKind ?? null,
            confidentiality,
            clinicalStatus: payload.clinicalStatus ?? null,
            conductTags: payload.conductTags ?? [],
            subjective: payload.subjective ?? null,
            objective: payload.objective ?? null,
            assessment: payload.assessment ?? null,
            plan: payload.plan ?? null,
            freeNotes: payload.freeNotes ?? null,
            eventDate: payload.eventDate ?? null,
            appointmentId: payload.appointmentId ?? null,
            source: payload.source ?? RecordSource.MANUAL,
            importedDocumentId: payload.importedDocumentId ? ImportedDocumentId.from(payload.importedDocumentId) : null,
            wasHumanEdited: payload.wasHumanEdited ?? false,
            isLocked: false,
            files: [],
        });

        if (payload.files && payload.files.length > 0) {
            const files = payload.files.map(
                (f) =>
                    new File({
                        id: FileId.generate(),
                        clinicId: actor.clinicId,
                        createdByMemberId: actor.clinicMemberId,
                        recordId: record.id,
                        patientId: null,
                        fileName: f.fileName,
                        url: f.url,
                        description: f.description,
                        createdAt: now,
                        updatedAt: now,
                        deletedAt: null,
                    })
            );

            record.files = files;
        }

        await this.recordRepository.save(record);

        this.eventDispatcher.dispatch(actor, record);

        return new RecordDto(record);
    }
}
