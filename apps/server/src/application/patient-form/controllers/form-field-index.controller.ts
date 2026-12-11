import {Controller, Get, Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam, ZodValidationPipe} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {FormFieldIndexDto} from '@application/patient-form/dtos';
import {FormFieldIndexerService} from '@application/patient-form/services';
import {Actor} from '@domain/@shared/actor';
import {PatientFormPermission} from '@domain/auth';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {PatientFormId} from '@domain/patient-form/entities';
import {PatientId} from '@domain/patient/entities';

const searchIndexSchema = z.object({
    specialty: z.nativeEnum(AiSpecialtyGroup).optional(),
    fieldId: z.string().optional(),
    patientFormId: entityId(PatientFormId).optional(),
});

const patientParamSchema = z.object({
    patientId: entityId(PatientId),
});

@ApiTags('FormFieldIndex')
@Controller()
export class FormFieldIndexController {
    constructor(private readonly indexerService: FormFieldIndexerService) {}

    @ApiOperation({
        summary: "List indexed fields from a patient's forms",
        parameters: [entityIdParam('Patient ID', 'patientId')],
        responses: [{status: 200, description: 'Indexed fields'}],
    })
    @Authorize(PatientFormPermission.VIEW)
    @Get('patients/:patientId/form-field-index')
    async listByPatient(
        @RequestActor() actor: Actor,
        @ValidatedParam('patientId', patientParamSchema.shape.patientId) patientId: PatientId,
        @Query(new ZodValidationPipe(searchIndexSchema)) query: z.infer<typeof searchIndexSchema>
    ): Promise<FormFieldIndexDto[]> {
        // Antes do F20 esta rota ignorava paciente e clínica e devolvia o índice de todos.
        const results = await this.indexerService.search({
            clinicId: actor.clinicId,
            patientId,
            fieldId: query.fieldId,
            specialtyGroup: query.specialty,
        });

        return results.map((r) => new FormFieldIndexDto(r));
    }

    @ApiOperation({
        summary: 'Search indexed fields across all patients',
        responses: [{status: 200, description: 'Indexed fields'}],
    })
    @Authorize(PatientFormPermission.VIEW)
    @Get('form-field-index/search')
    async globalSearch(
        @RequestActor() actor: Actor,
        @Query(new ZodValidationPipe(searchIndexSchema)) query: z.infer<typeof searchIndexSchema>
    ): Promise<FormFieldIndexDto[]> {
        const results = await this.indexerService.search({
            clinicId: actor.clinicId,
            patientFormId: query.patientFormId,
            fieldId: query.fieldId,
            specialtyGroup: query.specialty,
        });

        return results.map((r) => new FormFieldIndexDto(r));
    }
}
