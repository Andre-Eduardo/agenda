import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {FinancialAccountId} from '@domain/financial-account/entities';

export const openCashierSchema = z.object({
    openingFloatBrl: z.number().min(0).max(1_000_000).openapi({description: 'Change placed in the drawer (BRL)'}),
    cashAccountId: entityId(FinancialAccountId)
        .nullish()
        .openapi({description: 'Cash drawer account; the default one when omitted'}),
});

export class OpenCashierDto extends createZodDto(openCashierSchema) {}
