import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {EntityDto} from '@application/@shared/dto';
import {createZodDto} from '@application/@shared/validation/dto';
import {datetime, entityId} from '@application/@shared/validation/schemas';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';
import {CardReceivableId, CardReceivableStatus} from '@domain/financial-entry/entities';
import type {CardFeeRule, CardReceivable} from '@domain/financial-entry/entities';

const cardMethod = z.enum([PaymentMethod.CREDIT_CARD, PaymentMethod.DEBIT_CARD]);

export const createCardFeeRuleSchema = z.object({
    accountId: entityId(FinancialAccountId),
    paymentMethod: cardMethod,
    installments: z.number().int().min(1).max(24).default(1),
    feePercent: z.number().min(0).max(100).multipleOf(0.01).openapi({example: 3.49}),
    settlementDays: z.number().int().min(0).max(400).openapi({description: 'Days until the first deposit'}),
});

export class CreateCardFeeRuleDto extends createZodDto(createCardFeeRuleSchema) {}

export const updateCardFeeRuleSchema = z.object({
    feePercent: z.number().min(0).max(100).multipleOf(0.01),
    settlementDays: z.number().int().min(0).max(400),
});

export class UpdateCardFeeRuleDto extends createZodDto(updateCardFeeRuleSchema) {}

export const listCardReceivablesSchema = z.object({
    status: z.nativeEnum(CardReceivableStatus).optional(),
    accountId: entityId(FinancialAccountId).optional(),
    from: datetime.optional(),
    to: datetime.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export class ListCardReceivablesDto extends createZodDto(listCardReceivablesSchema) {}

export const settleCardReceivablesSchema = z.object({
    receivableIds: z.array(entityId(CardReceivableId)).min(1).max(200),
    destinationAccountId: entityId(FinancialAccountId)
        .nullish()
        .openapi({description: 'Account that got the deposit; the default bank account when omitted'}),
    settledAt: datetime.nullish(),
});

export class SettleCardReceivablesDto extends createZodDto(settleCardReceivablesSchema) {}

@ApiSchema({name: 'CardFeeRule'})
export class CardFeeRuleDto extends EntityDto {
    @ApiProperty({format: 'uuid'})
    accountId: string;

    @ApiProperty({type: 'string', nullable: true})
    accountName: string | null;

    @ApiProperty({enum: PaymentMethod, enumName: 'PaymentMethod'})
    paymentMethod: PaymentMethod;

    @ApiProperty()
    installments: number;

    @ApiProperty({example: 3.49})
    feePercent: number;

    @ApiProperty()
    settlementDays: number;

    constructor(rule: CardFeeRule, accountName: string | null) {
        super(rule);
        this.accountId = rule.accountId.toString();
        this.accountName = accountName;
        this.paymentMethod = rule.paymentMethod;
        this.installments = rule.installments;
        this.feePercent = rule.feeBps / 100;
        this.settlementDays = rule.settlementDays;
    }
}

@ApiSchema({name: 'CardReceivable'})
export class CardReceivableDto extends EntityDto {
    @ApiProperty({format: 'uuid'})
    accountId: string;

    @ApiProperty({type: 'string', nullable: true})
    accountName: string | null;

    @ApiProperty({format: 'uuid'})
    paymentMovementId: string;

    @ApiProperty({enum: PaymentMethod, enumName: 'PaymentMethod'})
    paymentMethod: PaymentMethod;

    @ApiProperty()
    installmentNumber: number;

    @ApiProperty()
    installmentCount: number;

    @ApiProperty()
    grossBrl: number;

    @ApiProperty()
    feeBrl: number;

    @ApiProperty()
    netBrl: number;

    @ApiProperty({format: 'date-time'})
    expectedAt: string;

    @ApiProperty({enum: CardReceivableStatus, enumName: 'CardReceivableStatus'})
    status: CardReceivableStatus;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    settledAt: string | null;

    constructor(receivable: CardReceivable, accountName: string | null) {
        super(receivable);
        this.accountId = receivable.accountId.toString();
        this.accountName = accountName;
        this.paymentMovementId = receivable.paymentMovementId.toString();
        this.paymentMethod = receivable.paymentMethod;
        this.installmentNumber = receivable.installmentNumber;
        this.installmentCount = receivable.installmentCount;
        this.grossBrl = brlFromCents(receivable.grossCents);
        this.feeBrl = brlFromCents(receivable.feeCents);
        this.netBrl = brlFromCents(receivable.netCents);
        this.expectedAt = receivable.expectedAt.toISOString();
        this.status = receivable.status;
        this.settledAt = receivable.settledAt?.toISOString() ?? null;
    }
}

@ApiSchema({name: 'PaginatedCardReceivables'})
export class PaginatedCardReceivablesDto {
    @ApiProperty({type: () => [CardReceivableDto]})
    data!: CardReceivableDto[];

    @ApiProperty()
    totalCount!: number;

    @ApiProperty({description: 'Net sum of all matching receivables (BRL)'})
    totalNetBrl!: number;
}
