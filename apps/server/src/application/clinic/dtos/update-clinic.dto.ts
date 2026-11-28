import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {AiSpecialtyGroup} from '@domain/form-template/entities';

export const updateClinicSchema = z.object({
    name: z.string().min(1).max(255).optional(),
    phone: z.string().nullish(),
    email: z.string().email().nullish(),
    street: z.string().nullish(),
    number: z.string().nullish(),
    complement: z.string().nullish(),
    neighborhood: z.string().nullish(),
    city: z.string().nullish(),
    state: z.string().nullish(),
    zipCode: z.string().nullish(),
    country: z.string().nullish(),
    logoUrl: z.string().url().nullish(),
    clinicSpecialties: z.array(z.nativeEnum(AiSpecialtyGroup)).optional(),
    roomManagementEnabled: z.boolean().optional(),
    /** Liga a recepção e o painel de chamada (opcional no SOLO). */
    receptionEnabled: z.boolean().optional(),
    cashierEnabled: z.boolean().optional(),
    /** Exige triagem liberada antes de o paciente poder ser chamado. */
    triageRequired: z.boolean().optional(),
});

export class UpdateClinicDto extends createZodDto(updateClinicSchema) {}
