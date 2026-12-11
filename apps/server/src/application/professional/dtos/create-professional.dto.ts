import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {CouncilKind, ProfessionKind} from '@domain/professional-profile/entities';

const createProfessionalInputSchema = z.object({
    /** Professional registration number (CRM, CRP, COREN, etc.) */
    registrationNumber: z.string().nullish().openapi({example: 'CRM-SP 12345'}),
    /** Free-form specialty as typed by the user */
    specialty: z.string().nullish().openapi({example: 'Cardiology'}),
    /** Normalized specialty enum, derived from `specialty` server-side */
    specialtyNormalized: z.nativeEnum(AiSpecialtyGroup).nullish(),
    /** Profession that defines the profile. Inferred from the specialty when omitted. */
    professionKind: z.nativeEnum(ProfessionKind).optional(),
    council: z.nativeEnum(CouncilKind).nullish(),
    councilState: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .nullish()
        .openapi({example: 'SP'}),
});

export class CreateProfessionalInputDto extends createZodDto(createProfessionalInputSchema) {}

export const createProfessionalSchema = createProfessionalInputSchema.extend({
    /** ClinicMember that this Professional record extends 1:1 (must have role=PROFESSIONAL). */
    clinicMemberId: entityId(ClinicMemberId),
});

export type CreateProfessionalDto = z.infer<typeof createProfessionalSchema>;
