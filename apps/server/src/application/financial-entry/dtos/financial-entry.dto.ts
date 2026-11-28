import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {EntityDto} from '@application/@shared/dto';
import {AccountMovementDto} from '@application/appointment-payment/dtos';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {
    FinancialCategoryKind,
    FinancialEntryDirection,
    FinancialEntryOriginType,
    FinancialEntryStatus,
} from '@domain/financial-entry/entities';
import type {FinancialCategory, FinancialEntry} from '@domain/financial-entry/entities';

@ApiSchema({name: 'FinancialCategory'})
export class FinancialCategoryDto extends EntityDto {
    @ApiProperty({example: 'Aluguel'})
    name: string;

    @ApiProperty({enum: FinancialCategoryKind, enumName: 'FinancialCategoryKind'})
    kind: FinancialCategoryKind;

    @ApiProperty()
    active: boolean;

    @ApiProperty({description: 'Used by automatic entries; cannot be renamed or deactivated'})
    isSystem: boolean;

    constructor(category: FinancialCategory) {
        super(category);
        this.name = category.name;
        this.kind = category.kind;
        this.active = category.active;
        this.isSystem = category.isSystem;
    }
}

@ApiSchema({name: 'FinancialEntry'})
export class FinancialEntryDto extends EntityDto {
    @ApiProperty({enum: FinancialEntryDirection, enumName: 'FinancialEntryDirection'})
    direction: FinancialEntryDirection;

    @ApiProperty({enum: FinancialEntryOriginType, enumName: 'FinancialEntryOriginType'})
    originType: FinancialEntryOriginType;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    originId: string | null;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    appointmentPaymentId: string | null;

    @ApiProperty()
    description: string;

    @ApiProperty({enum: FinancialEntryStatus, enumName: 'FinancialEntryStatus'})
    status: FinancialEntryStatus;

    @ApiProperty()
    amountBrl: number;

    @ApiProperty({description: 'Received (receivable) or paid (payable), net of refunds'})
    settledBrl: number;

    @ApiProperty()
    remainingBrl: number;

    @ApiProperty({format: 'date-time'})
    competencyDate: string;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    dueDate: string | null;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    categoryId: string | null;

    @ApiProperty({type: 'string', nullable: true})
    categoryName: string | null;

    @ApiProperty({type: 'string', nullable: true, description: 'Supplier, patient or professional'})
    counterparty: string | null;

    @ApiProperty({type: 'integer', nullable: true})
    seriesNumber: number | null;

    @ApiProperty({type: 'integer', nullable: true})
    seriesCount: number | null;

    @ApiProperty({type: 'string', nullable: true})
    notes: string | null;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    canceledAt: string | null;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    lastSettledAt: string | null;

    @ApiProperty({type: [AccountMovementDto]})
    movements: AccountMovementDto[];

    constructor(entry: FinancialEntry, names: {categories: Map<string, string>; accounts: Map<string, string>}) {
        super(entry);
        this.direction = entry.direction;
        this.originType = entry.originType;
        this.originId = entry.originId;
        this.appointmentPaymentId = entry.appointmentPaymentId?.toString() ?? null;
        this.description = entry.description;
        this.status = entry.status();
        this.amountBrl = brlFromCents(entry.amountCents);
        this.settledBrl = brlFromCents(entry.receivedCents());
        this.remainingBrl = entry.isCanceled() ? 0 : brlFromCents(entry.remainingCents());
        this.competencyDate = entry.competencyDate.toISOString();
        this.dueDate = entry.dueDate?.toISOString() ?? null;
        this.categoryId = entry.categoryId?.toString() ?? null;
        this.categoryName = entry.categoryId ? (names.categories.get(entry.categoryId.toString()) ?? null) : null;
        this.counterparty = entry.counterparty;
        this.seriesNumber = entry.seriesNumber;
        this.seriesCount = entry.seriesCount;
        this.notes = entry.notes;
        this.canceledAt = entry.canceledAt?.toISOString() ?? null;
        this.lastSettledAt = entry.lastReceivedAt()?.toISOString() ?? null;
        this.movements = entry.movements.map(
            (movement) => new AccountMovementDto(movement, names.accounts.get(movement.accountId.toString()) ?? null)
        );
    }
}

@ApiSchema({name: 'PaginatedFinancialEntries'})
export class PaginatedFinancialEntriesDto {
    @ApiProperty({type: () => [FinancialEntryDto]})
    data!: FinancialEntryDto[];

    @ApiProperty()
    totalCount!: number;

    @ApiProperty({description: 'Sum still open of all matching entries (BRL)'})
    totalRemainingBrl!: number;
}

@ApiSchema({name: 'CashFlowBucket'})
export class CashFlowBucketDto {
    @ApiProperty({example: '2026-11', description: 'Day (YYYY-MM-DD) or month (YYYY-MM)'})
    period!: string;

    @ApiProperty({description: 'Money that came in (receipts minus refunds)'})
    realizedInBrl!: number;

    @ApiProperty({description: 'Money that went out (payments, card fees)'})
    realizedOutBrl!: number;

    @ApiProperty({description: 'Open receivables due in the period'})
    forecastInBrl!: number;

    @ApiProperty({description: 'Open payables due in the period'})
    forecastOutBrl!: number;

    @ApiProperty({description: 'Card installments the acquirer will deposit in the period (net)'})
    cardToReceiveBrl!: number;

    @ApiProperty({description: 'Realized plus forecast in minus out'})
    netBrl!: number;

    @ApiProperty({description: 'Running balance from the opening balance'})
    balanceBrl!: number;
}

@ApiSchema({name: 'CashFlow'})
export class CashFlowDto {
    @ApiProperty({description: 'Balance of all accounts at the start of the period (BRL)'})
    openingBalanceBrl!: number;

    @ApiProperty({type: [CashFlowBucketDto]})
    buckets!: CashFlowBucketDto[];

    @ApiProperty()
    totalRealizedInBrl!: number;

    @ApiProperty()
    totalRealizedOutBrl!: number;

    @ApiProperty()
    totalForecastInBrl!: number;

    @ApiProperty()
    totalForecastOutBrl!: number;

    @ApiProperty({description: 'Open entries due before the period (overdue)'})
    overdueInBrl!: number;

    @ApiProperty()
    overdueOutBrl!: number;
}
