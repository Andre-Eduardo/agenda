import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {pagination} from '@application/@shared/validation/schemas/pagination.schema';
import {AiSpecialtyGroup, FormTemplateId} from '@domain/form-template/entities';
import {FormResponseStatus} from '@domain/patient-form/entities';
import {PatientId} from '@domain/patient/entities';

export const searchPatientFormsSchema = z
    .object({
        specialty: z.nativeEnum(AiSpecialtyGroup).optional(),
        status: z.nativeEnum(FormResponseStatus).optional(),
        templateId: entityId(FormTemplateId).optional().openapi({description: 'Only forms of this template'}),
    })
    .merge(pagination(['appliedAt', 'createdAt', 'updatedAt', 'completedAt']));

export class SearchPatientFormsDto extends createZodDto(searchPatientFormsSchema) {}

export const patientFormPatientParamSchema = z.object({
    patientId: entityId(PatientId),
});

export const patientFormScoresQuerySchema = z.object({
    templateId: entityId(FormTemplateId).openapi({description: 'Scored form template'}),
});

export class PatientFormScoresQueryDto extends createZodDto(patientFormScoresQuerySchema) {}
