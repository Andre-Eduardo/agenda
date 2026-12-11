import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {RecordId} from '@domain/record/entities';

export const recordAccessGrantBodySchema = z.object({
    memberId: entityId(ClinicMemberId).openapi({description: 'Member who receives (or loses) read access'}),
    canView: z.boolean().openapi({description: 'true grants read access to the record; false revokes it'}),
    reason: z.string().max(500).nullish().openapi({example: 'Supervisão clínica'}),
});

export class RecordAccessGrantBodyDto extends createZodDto(recordAccessGrantBodySchema) {}

export const recordAccessGrantSchema = recordAccessGrantBodySchema.extend({
    id: entityId(RecordId),
});

export type RecordAccessGrantDto = z.infer<typeof recordAccessGrantSchema>;
