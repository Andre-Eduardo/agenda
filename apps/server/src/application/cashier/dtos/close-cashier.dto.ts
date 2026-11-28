import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {PaymentMethod} from '@domain/appointment-payment/entities';

export const closeCashierSchema = z.object({
    declared: z
        .array(
            z.object({
                paymentMethod: z.nativeEnum(PaymentMethod),
                amountBrl: z.number().min(0).max(10_000_000),
            })
        )
        .max(10)
        .openapi({description: 'Amount counted per payment method; missing methods count as zero'}),
    note: z.string().trim().max(1000).nullish(),
});

export class CloseCashierDto extends createZodDto(closeCashierSchema) {}

export const reconcileCashierSchema = z.object({
    note: z.string().trim().max(1000).nullish().openapi({description: 'Required when there is a difference'}),
});

export class ReconcileCashierDto extends createZodDto(reconcileCashierSchema) {}
