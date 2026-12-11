import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import {RecordDto, UpdateRecordDto} from '@application/record/dtos';
import {InvalidInputException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {EventDispatcher} from '@domain/event';
import {PatientId} from '@domain/patient/entities';
import {getProfessionProfile} from '@domain/professional-profile/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {ImportedDocumentId} from '@domain/record/entities';
import {ImportedDocumentRepository} from '@domain/record/imported-document.repository';
import {RecordRepository} from '@domain/record/record.repository';

@Injectable()
export class UpdateRecordService implements ApplicationService<UpdateRecordDto, RecordDto> {
    constructor(
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly recordRepository: RecordRepository,
        private readonly importedDocumentRepository: ImportedDocumentRepository,
        private readonly recordAuthorAccess: RecordAuthorAccess,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    @Transactional()
    async execute({actor, payload: {id, ...props}}: Command<UpdateRecordDto>): Promise<RecordDto> {
        await this.recordRepository.lockForChange(id, actor.clinicId);

        const record = await this.recordRepository.findById(id);

        if (record === null) {
            throw new ResourceNotFoundException('Record not found.', id.toString());
        }

        await this.recordAuthorAccess.assertCanWrite(actor, record);
        await this.patientAccessChecker.assertCanAccess(actor, PatientId.from(record.patientId.toString()), 'write');

        record.assertEditable();

        if (props.recordKind) {
            const professional = await this.professionalRepository.findById(record.responsibleProfessionalId);
            const kinds = professional ? getProfessionProfile(professional.professionKind).recordKinds : [];

            if (!kinds.some((option) => option.kind === props.recordKind)) {
                throw new InvalidInputException('RECORD_KIND_NOT_ALLOWED_FOR_PROFESSION');
            }
        }

        let importedDocumentId;

        if (props.importedDocumentId === undefined) {
            importedDocumentId = undefined;
        } else if (props.importedDocumentId) {
            importedDocumentId = ImportedDocumentId.from(props.importedDocumentId);
            const importedDocument = await this.importedDocumentRepository.findById(importedDocumentId);

            if (importedDocument === null) {
                throw new ResourceNotFoundException('Imported document not found.', props.importedDocumentId);
            }

            assertEntityBelongsToClinic(importedDocument.clinicId, actor.clinicId);

            if (!importedDocument.patientId.equals(record.patientId)) {
                throw new ResourceNotFoundException(
                    'Imported document does not belong to patient.',
                    props.importedDocumentId
                );
            }
        } else {
            importedDocumentId = null;
        }

        const changeProps = {
            ...props,
            importedDocumentId,
        };

        record.change(changeProps);

        await this.recordRepository.save(record);

        this.eventDispatcher.dispatch(actor, record);

        return new RecordDto(record);
    }
}
