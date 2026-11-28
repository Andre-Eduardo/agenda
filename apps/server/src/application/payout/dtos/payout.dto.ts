import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {EntityDto} from '@application/@shared/dto';
import {createZodDto} from '@application/@shared/validation/dto';
import {entityId} from '@application/@shared/validation/schemas';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {PayoutBasis, PayoutRuleKind, ProfessionalPayoutStatus} from '@domain/payout/entities';
import type {PayoutItem, PayoutRule, ProfessionalPayout} from '@domain/payout/entities';

const period = z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .openapi({example: '2026-11', description: 'Month (YYYY-MM)'});

export const payoutRuleSchema = z.object({
    memberId: entityId(ClinicMemberId),
    procedureId: z.string().uuid().nullish().openapi({description: 'Only for this procedure'}),
    insurancePlanId: z.string().uuid().nullish().openapi({description: 'Only for this insurance plan'}),
    kind: z.nativeEnum(PayoutRuleKind),
    percent: z.number().min(0).max(100).multipleOf(0.01).nullish().openapi({description: 'When kind = PERCENT'}),
    fixedBrl: z.number().min(0).max(1_000_000).multipleOf(0.01).nullish().openapi({description: 'When kind = FIXED'}),
    basis: z.nativeEnum(PayoutBasis).default(PayoutBasis.GROSS),
});

export class CreatePayoutRuleDto extends createZodDto(payoutRuleSchema) {}

export const updatePayoutRuleSchema = payoutRuleSchema.pick({kind: true, percent: true, fixedBrl: true, basis: true});

export class UpdatePayoutRuleDto extends createZodDto(updatePayoutRuleSchema) {}

export const listPayoutRulesSchema = z.object({memberId: entityId(ClinicMemberId).optional()});

export class ListPayoutRulesDto extends createZodDto(listPayoutRulesSchema) {}

export const payoutPeriodSchema = z.object({memberId: entityId(ClinicMemberId), period});

export class PreviewPayoutDto extends createZodDto(payoutPeriodSchema) {}

export class ClosePayoutDto extends createZodDto(payoutPeriodSchema) {}

export const listPayoutsSchema = z.object({
    memberId: entityId(ClinicMemberId).optional(),
    period: period.optional(),
});

export class ListPayoutsDto extends createZodDto(listPayoutsSchema) {}

@ApiSchema({name: 'PayoutRule'})
export class PayoutRuleDto extends EntityDto {
    @ApiProperty({format: 'uuid'})
    memberId: string;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    procedureId: string | null;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true})
    insurancePlanId: string | null;

    @ApiProperty({enum: PayoutRuleKind, enumName: 'PayoutRuleKind'})
    kind: PayoutRuleKind;

    @ApiProperty({type: 'number', nullable: true})
    percent: number | null;

    @ApiProperty({type: 'number', nullable: true})
    fixedBrl: number | null;

    @ApiProperty({enum: PayoutBasis, enumName: 'PayoutBasis'})
    basis: PayoutBasis;

    @ApiProperty({example: '40,00%'})
    summary: string;

    constructor(rule: PayoutRule) {
        super(rule);
        this.memberId = rule.memberId.toString();
        this.procedureId = rule.procedureId;
        this.insurancePlanId = rule.insurancePlanId;
        this.kind = rule.kind;
        this.percent = rule.percentBps === null ? null : rule.percentBps / 100;
        this.fixedBrl = rule.fixedCents === null ? null : brlFromCents(rule.fixedCents);
        this.basis = rule.basis;
        this.summary = rule.summary();
    }
}

@ApiSchema({name: 'PayoutItem'})
export class PayoutItemDto {
    @ApiProperty({format: 'uuid'})
    appointmentId: string;

    @ApiProperty()
    description: string;

    @ApiProperty({format: 'date-time'})
    occurredAt: string;

    @ApiProperty({description: 'Received in the month (negative for a refund of an earlier month)'})
    baseBrl: number;

    @ApiProperty()
    amountBrl: number;

    @ApiProperty()
    ruleSummary: string;

    constructor(item: PayoutItem) {
        this.appointmentId = item.appointmentId;
        this.description = item.description;
        this.occurredAt = item.occurredAt.toISOString();
        this.baseBrl = brlFromCents(item.baseCents);
        this.amountBrl = brlFromCents(item.amountCents);
        this.ruleSummary = item.ruleSummary;
    }
}

@ApiSchema({name: 'PayoutPreview'})
export class PayoutPreviewDto {
    @ApiProperty({format: 'uuid'})
    memberId: string;

    @ApiProperty({type: 'string', nullable: true})
    memberName: string | null;

    @ApiProperty({example: '2026-11'})
    period: string;

    @ApiProperty()
    totalBrl: number;

    @ApiProperty({type: [PayoutItemDto]})
    items: PayoutItemDto[];

    @ApiProperty({type: 'string', format: 'uuid', nullable: true, description: 'Closed payout of the month, if any'})
    closedPayoutId: string | null;

    constructor(props: {
        memberId: string;
        memberName: string | null;
        period: string;
        items: PayoutItem[];
        closedPayoutId: string | null;
    }) {
        this.memberId = props.memberId;
        this.memberName = props.memberName;
        this.period = props.period;
        this.totalBrl = brlFromCents(
            Math.max(
                props.items.reduce((sum, item) => sum + item.amountCents, 0),
                0
            )
        );
        this.items = props.items.map((item) => new PayoutItemDto(item));
        this.closedPayoutId = props.closedPayoutId;
    }
}

@ApiSchema({name: 'ProfessionalPayout'})
export class ProfessionalPayoutDto extends EntityDto {
    @ApiProperty({format: 'uuid'})
    memberId: string;

    @ApiProperty({type: 'string', nullable: true})
    memberName: string | null;

    @ApiProperty({example: '2026-11'})
    period: string;

    @ApiProperty({enum: ProfessionalPayoutStatus, enumName: 'ProfessionalPayoutStatus'})
    status: ProfessionalPayoutStatus;

    @ApiProperty()
    totalBrl: number;

    @ApiProperty({description: 'Paid so far through the payable entry'})
    paidBrl: number;

    @ApiProperty({type: 'string', format: 'uuid', nullable: true, description: 'Payable entry created at closing'})
    entryId: string | null;

    @ApiProperty({format: 'date-time'})
    closedAt: string;

    @ApiProperty({type: 'string', format: 'date-time', nullable: true})
    canceledAt: string | null;

    @ApiProperty({type: [PayoutItemDto]})
    items: PayoutItemDto[];

    constructor(payout: ProfessionalPayout, memberName: string | null, paidCents: number) {
        super(payout);
        this.memberId = payout.memberId.toString();
        this.memberName = memberName;
        this.period = payout.period;
        this.status = payout.status;
        this.totalBrl = brlFromCents(payout.totalCents);
        this.paidBrl = brlFromCents(paidCents);
        this.entryId = payout.entryId?.toString() ?? null;
        this.closedAt = payout.closedAt.toISOString();
        this.canceledAt = payout.canceledAt?.toISOString() ?? null;
        this.items = payout.items.map((item) => new PayoutItemDto(item));
    }
}
