import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {FinancialAccountId} from '@domain/financial-account/entities';

export const reinforceCashierSchema = z.object({
    amountBrl: z.number().positive().max(1_000_000),
    reason: z.string().trim().min(1).max(500),
});

export class ReinforceCashierDto extends createZodDto(reinforceCashierSchema) {}

export const withdrawCashierSchema = reinforceCashierSchema.extend({
    destinationAccountId: entityId(FinancialAccountId)
        .nullish()
        .openapi({description: 'Account that receives the money (e.g. bank); none when it goes to the safe'}),
});

export class WithdrawCashierDto extends createZodDto(withdrawCashierSchema) {}
