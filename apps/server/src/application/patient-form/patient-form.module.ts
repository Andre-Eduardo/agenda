import {Module} from '@nestjs/common';
import {FormAiContextController} from '@application/patient-form/controllers/form-ai-context.controller';
import {FormFieldIndexController} from '@application/patient-form/controllers/form-field-index.controller';
import {PatientFormController} from '@application/patient-form/controllers/patient-form.controller';
import {
    StartPatientFormService,
    SavePatientFormDraftService,
    CompletePatientFormService,
    GetPatientFormService,
    SearchPatientFormsService,
    GetPatientFormScoresService,
    FormResponseValidatorService,
    FormScoringService,
    FormFieldIndexerService,
    FormAiContextService,
    BuildRecordFromPatientFormService,
} from '@application/patient-form/services';
import {InfrastructureModule} from '@infrastructure/infrastructure.module';

@Module({
    imports: [InfrastructureModule],
    controllers: [PatientFormController, FormFieldIndexController, FormAiContextController],
    providers: [
        StartPatientFormService,
        SavePatientFormDraftService,
        CompletePatientFormService,
        GetPatientFormService,
        SearchPatientFormsService,
        GetPatientFormScoresService,
        FormResponseValidatorService,
        FormScoringService,
        FormFieldIndexerService,
        FormAiContextService,
        BuildRecordFromPatientFormService,
    ],
})
export class PatientFormModule {}
