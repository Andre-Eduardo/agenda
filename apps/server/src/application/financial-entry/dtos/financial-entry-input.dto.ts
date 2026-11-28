import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {datetime, entityId} from '@application/@shared/validation/schemas';
import {receiptPartsSchema} from '@application/appointment-payment/dtos/receipt-part.dto';
import {
    FinancialCategoryId,
    FinancialCategoryKind,
    FinancialEntryDirection,
    FinancialEntryOriginType,
    FinancialSeriesKind,
} from '@domain/financial-entry/entities';

const money = z.number().positive().multipleOf(0.01).max(100_000_000);

export const createFinancialEntrySchema = z.object({
    direction: z
        .nativeEnum(FinancialEntryDirection)
        .openapi({description: 'PAYABLE for an expense, RECEIVABLE for an income'}),
    description: z.string().trim().min(1).max(255),
    amountBrl: money.openapi({description: 'Total amount; split across installments when series.kind = INSTALLMENTS'}),
    competencyDate: datetime,
    dueDate: datetime.nullish(),
    categoryId: entityId(FinancialCategoryId).nullish(),
    counterparty: z.string().trim().max(255).nullish(),
    notes: z.string().trim().max(1000).nullish(),
    series: z
        .object({kind: z.nativeEnum(FinancialSeriesKind), count: z.number().int().min(1).max(120)})
        .nullish()
        .openapi({description: 'Installments (total split) or monthly recurrence (same amount every month)'}),
    /** Já pago/recebido no lançamento (só a primeira parcela). */
    settleNow: receiptPartsSchema.nullish(),
});

export class CreateFinancialEntryDto extends createZodDto(createFinancialEntrySchema) {}

export const updateFinancialEntrySchema = z.object({
    description: z.string().trim().min(1).max(255).optional(),
    amountBrl: money.optional(),
    dueDate: datetime.nullish(),
    categoryId: entityId(FinancialCategoryId).nullish(),
    counterparty: z.string().trim().max(255).nullish(),
    notes: z.string().trim().max(1000).nullish(),
});

export class UpdateFinancialEntryDto extends createZodDto(updateFinancialEntrySchema) {}

export const listFinancialEntriesSchema = z.object({
    direction: z.nativeEnum(FinancialEntryDirection).optional(),
    originType: z.nativeEnum(FinancialEntryOriginType).optional(),
    categoryId: entityId(FinancialCategoryId).optional(),
    from: datetime.optional().openapi({description: 'Due (or competency) date from'}),
    to: datetime.optional().openapi({description: 'Due (or competency) date up to'}),
    openOnly: z
        .enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional(),
    includeCanceled: z
        .enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export class ListFinancialEntriesDto extends createZodDto(listFinancialEntriesSchema) {}

export const settleFinancialEntrySchema = z.object({
    parts: receiptPartsSchema,
    settledAt: datetime.nullish().openapi({description: 'When the money moved; now when omitted'}),
});

export class SettleFinancialEntryDto extends createZodDto(settleFinancialEntrySchema) {}

export const refundFinancialEntrySchema = z.object({
    reason: z.string().trim().min(1).max(500),
});

export class RefundFinancialEntryDto extends createZodDto(refundFinancialEntrySchema) {}

export const createFinancialCategorySchema = z.object({
    name: z.string().trim().min(1).max(120),
    kind: z.nativeEnum(FinancialCategoryKind),
});

export class CreateFinancialCategoryDto extends createZodDto(createFinancialCategorySchema) {}

export const updateFinancialCategorySchema = z.object({
    name: z.string().trim().min(1).max(120),
    active: z.boolean(),
});

export class UpdateFinancialCategoryDto extends createZodDto(updateFinancialCategorySchema) {}

export const getCashFlowSchema = z.object({
    from: datetime,
    to: datetime,
    groupBy: z.enum(['day', 'month']).default('month'),
});

export class GetCashFlowDto extends createZodDto(getCashFlowSchema) {}
