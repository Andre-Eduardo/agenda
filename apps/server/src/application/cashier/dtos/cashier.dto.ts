import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {EntityDto} from '@application/@shared/dto';
import {AccountMovementDto} from '@application/appointment-payment/dtos';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {CashierStatus} from '@domain/cashier/entities';
import type {Cashier} from '@domain/cashier/entities';

@ApiSchema({name: 'CashierMethodTotal'})
export class CashierMethodTotalDto {
    @ApiProperty({enum: PaymentMethod, enumName: 'PaymentMethod'})
    paymentMethod: PaymentMethod;

    @ApiProperty({description: 'What the system expects for this method (BRL)'})
    expectedBrl: number;

    @ApiProperty({type: 'number', nullable: true, description: 'What the operator declared at closing (BRL)'})
    declaredBrl: number | null;

    @ApiProperty({type: 'number', nullable: true, description: 'Declared minus expected; null while open'})
    differenceBrl: number | null;

    constructor(props: {paymentMethod: PaymentMethod; expectedCents: number; declaredCents: number | null}) {
        this.paymentMethod = props.paymentMethod;
        this.expectedBrl = brlFromCents(props.expectedCents);
        this.declaredBrl = props.declaredCents === null ? null : brlFromCents(props.declaredCents);
        this.differenceBrl =
            props.declaredCents === null ? null : brlFromCents(props.declaredCents - props.expectedCents);
    }
}

@ApiSchema({name: 'Cashier'})
export class CashierDto extends EntityDto {
    @ApiProperty({format: 'uuid'})
    clinicId: string;

    @ApiProperty({format: 'uuid'})
    operatorMemberId: string;

    @ApiProperty({type: 'string', nullable: true})
    operatorName: string | null;

    @ApiProperty({format: 'uuid'})
    cashAccountId: string;

    @ApiProperty({enum: CashierStatus, enumName: 'CashierStatus'})
    status: CashierStatus;

    @ApiProperty({example: '2026-11-28', description: 'Business day of the shift (clinic time zone)'})
    businessDate: string;

    @ApiProperty({description: 'True when the shift is still open from a previous day'})
    stale: boolean;

    @ApiProperty()
    openingFloatBrl: number;

    @ApiProperty({format: 'date-time'})
    openedAt: string;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    closedAt: string | null;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    closedByMemberId: string | null;

    @ApiProperty({type: 'string', nullable: true})
    closingNote: string | null;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    reconciledAt: string | null;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    reconciledByMemberId: string | null;

    @ApiProperty({type: 'string', nullable: true})
    reconciliationNote: string | null;

    @ApiProperty({description: 'Cash expected in the drawer now (BRL)'})
    expectedCashBrl: number;

    @ApiProperty({type: 'number', nullable: true, description: 'Declared minus expected, all methods; null while open'})
    differenceBrl: number | null;

    @ApiProperty({type: [CashierMethodTotalDto]})
    totals: CashierMethodTotalDto[];

    @ApiProperty({type: [AccountMovementDto], description: 'Movements of the shift, oldest first'})
    movements: AccountMovementDto[];

    constructor(props: {
        cashier: Cashier;
        operatorName: string | null;
        stale: boolean;
        totals: CashierMethodTotalDto[];
        expectedCashCents: number;
        movements: AccountMovementDto[];
    }) {
        const {cashier} = props;

        super(cashier);
        this.clinicId = cashier.clinicId.toString();
        this.operatorMemberId = cashier.operatorMemberId.toString();
        this.operatorName = props.operatorName;
        this.cashAccountId = cashier.cashAccountId.toString();
        this.status = cashier.status;
        this.businessDate = cashier.businessDate;
        this.stale = props.stale;
        this.openingFloatBrl = brlFromCents(cashier.openingFloatCents);
        this.openedAt = cashier.openedAt.toISOString();
        this.closedAt = cashier.closedAt?.toISOString() ?? null;
        this.closedByMemberId = cashier.closedByMemberId?.toString() ?? null;
        this.closingNote = cashier.closingNote;
        this.reconciledAt = cashier.reconciledAt?.toISOString() ?? null;
        this.reconciledByMemberId = cashier.reconciledByMemberId?.toString() ?? null;
        this.reconciliationNote = cashier.reconciliationNote;
        this.expectedCashBrl = brlFromCents(props.expectedCashCents);
        this.differenceBrl = cashier.isOpen() ? null : brlFromCents(cashier.differenceCents());
        this.totals = props.totals;
        this.movements = props.movements;
    }
}

@ApiSchema({name: 'CurrentCashier'})
export class CurrentCashierDto {
    @ApiProperty({description: 'Whether the clinic uses the cash register module'})
    enabled: boolean;

    @ApiProperty({type: CashierDto, nullable: true, description: 'Open shift of the current member, if any'})
    cashier: CashierDto | null;

    constructor(enabled: boolean, cashier: CashierDto | null) {
        this.enabled = enabled;
        this.cashier = cashier;
    }
}

@ApiSchema({name: 'CashierSummary'})
export class CashierSummaryDto extends EntityDto {
    @ApiProperty({format: 'uuid'})
    operatorMemberId: string;

    @ApiProperty({type: 'string', nullable: true})
    operatorName: string | null;

    @ApiProperty({enum: CashierStatus, enumName: 'CashierStatus'})
    status: CashierStatus;

    @ApiProperty({example: '2026-11-28'})
    businessDate: string;

    @ApiProperty({format: 'date-time'})
    openedAt: string;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    closedAt: string | null;

    @ApiProperty()
    openingFloatBrl: number;

    @ApiProperty({type: 'number', nullable: true, description: 'Declared minus expected; null while open'})
    differenceBrl: number | null;

    constructor(cashier: Cashier, operatorName: string | null) {
        super(cashier);
        this.operatorMemberId = cashier.operatorMemberId.toString();
        this.operatorName = operatorName;
        this.status = cashier.status;
        this.businessDate = cashier.businessDate;
        this.openedAt = cashier.openedAt.toISOString();
        this.closedAt = cashier.closedAt?.toISOString() ?? null;
        this.openingFloatBrl = brlFromCents(cashier.openingFloatCents);
        this.differenceBrl = cashier.isOpen() ? null : brlFromCents(cashier.differenceCents());
    }
}

@ApiSchema({name: 'PaginatedCashiers'})
export class PaginatedCashiersDto {
    @ApiProperty({type: () => [CashierSummaryDto]})
    data!: CashierSummaryDto[];

    @ApiProperty()
    totalCount!: number;
}
