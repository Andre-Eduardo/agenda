import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {CashierStatus} from '@domain/cashier/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const listCashiersSchema = z.object({
    operatorMemberId: entityId(ClinicMemberId).optional(),
    status: z.nativeEnum(CashierStatus).optional(),
    from: day.optional().openapi({description: 'Business day from (YYYY-MM-DD)'}),
    to: day.optional().openapi({description: 'Business day up to (YYYY-MM-DD)'}),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export class ListCashiersDto extends createZodDto(listCashiersSchema) {}
