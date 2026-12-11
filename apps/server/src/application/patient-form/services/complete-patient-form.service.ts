import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CompletePatientFormDto, PatientFormDto} from '@application/patient-form/dtos';
import {FormFieldIndexerService} from '@application/patient-form/services/form-field-indexer.service';
import {FormResponseValidatorService} from '@application/patient-form/services/form-response-validator.service';
import {FormScoringService} from '@application/patient-form/services/form-scoring.service';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {FormTemplateVersionRepository} from '@domain/form-template-version/form-template-version.repository';
import {inferSpecialtyGroup} from '@domain/form-template/entities';
import {PatientFormRepository} from '@domain/patient-form/patient-form.repository';

@Injectable()
export class CompletePatientFormService implements ApplicationService<CompletePatientFormDto, PatientFormDto> {
    constructor(
        private readonly patientFormRepository: PatientFormRepository,
        private readonly formTemplateVersionRepository: FormTemplateVersionRepository,
        private readonly validator: FormResponseValidatorService,
        private readonly scoring: FormScoringService,
        private readonly indexer: FormFieldIndexerService
    ) {}

    async execute({actor, payload}: Command<CompletePatientFormDto>): Promise<PatientFormDto> {
        const form = await this.patientFormRepository.findById(payload.patientFormId);

        if (!form || !form.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException('Patient form not found.', 'PatientForm');
        }

        const version = await this.formTemplateVersionRepository.findById(form.versionId);

        if (!version) {
            throw new ResourceNotFoundException('Form template version not found.', 'FormTemplateVersion');
        }

        const responseJson = {answers: payload.answers};

        // Full validation — all required fields must be present and well-typed
        this.validator.validate({
            definition: version.definitionJson,
            answers: payload.answers,
        });

        // Compute scores and classifications
        const computedJson = this.scoring.compute(version.definitionJson, payload.answers);

        form.complete(responseJson, computedJson ?? undefined);

        await this.patientFormRepository.save(form);

        // Reindex all fields for search and analytics
        await this.indexer.reindex(
            form.id,
            inferSpecialtyGroup(version.definitionJson.specialty),
            version.definitionJson,
            payload.answers
        );

        return new PatientFormDto(form);
    }
}
