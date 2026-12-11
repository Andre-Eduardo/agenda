import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {datetime, entityId} from '@application/@shared/validation/schemas';
import {
    RecordId,
    EvolutionTemplateType,
    AttendanceType,
    ClinicalStatusTag,
    ConductTag,
    RecordKind,
    RecordSource,
} from '@domain/record/entities';

const updateRecordInputSchema = z
    .object({
        description: z.string().min(1).nullish().openapi({example: 'Updated clinical note'}),
        title: z.string().max(255).optional().openapi({example: 'Follow-up consultation'}),
        templateType: z.nativeEnum(EvolutionTemplateType).optional(),
        attendanceType: z.nativeEnum(AttendanceType).optional(),
        recordKind: z.nativeEnum(RecordKind).nullish(),
        clinicalStatus: z.nativeEnum(ClinicalStatusTag).optional(),
        conductTags: z.array(z.nativeEnum(ConductTag)).optional(),
        subjective: z.string().optional(),
        objective: z.string().optional(),
        assessment: z.string().optional(),
        plan: z.string().optional(),
        freeNotes: z.string().optional(),
        eventDate: datetime.optional(),
        source: z.nativeEnum(RecordSource).optional(),
        importedDocumentId: z.string().uuid().optional(),
        wasHumanEdited: z.boolean().optional(),
    })
    .openapi({required: []});

export class UpdateRecordInputDto extends createZodDto(updateRecordInputSchema) {}

export const updateRecordSchema = updateRecordInputSchema.extend({
    id: entityId(RecordId),
});

export type UpdateRecordDto = z.infer<typeof updateRecordSchema>;
