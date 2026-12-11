import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {CouncilKind, ProfessionKind} from '@domain/professional-profile/entities';
import {ProfessionalId} from '@domain/professional/entities';
import {RoomId} from '@domain/room/entities';

const updateProfessionalInputSchema = z.object({
    registrationNumber: z.string().nullish().openapi({example: 'CRM-SP 12345'}),
    specialty: z.string().nullish().openapi({example: 'Neurology'}),
    specialtyNormalized: z.nativeEnum(AiSpecialtyGroup).nullish(),
    /** Profession that defines the profile. Inferred from the specialty when omitted. */
    professionKind: z.nativeEnum(ProfessionKind).optional(),
    council: z.nativeEnum(CouncilKind).nullish(),
    councilState: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .nullish()
        .openapi({example: 'SP'}),
    defaultRoomId: entityId(RoomId).nullish(),
});

export class UpdateProfessionalInputDto extends createZodDto(updateProfessionalInputSchema) {}

export const updateProfessionalSchema = updateProfessionalInputSchema.extend({
    id: entityId(ProfessionalId),
});

export type UpdateProfessionalDto = z.infer<typeof updateProfessionalSchema>;
