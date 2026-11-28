import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialEntryId} from '@domain/financial-entry/entities';
import {
    PayoutBasis,
    PayoutRule,
    PayoutRuleId,
    PayoutRuleKind,
    ProfessionalPayout,
    ProfessionalPayoutId,
    ProfessionalPayoutStatus,
} from '@domain/payout/entities';

export type PayoutRuleModel = PrismaClient.PayoutRule;
export type ProfessionalPayoutWithItemsModel = PrismaClient.ProfessionalPayout & {items: PrismaClient.PayoutItem[]};

@Injectable()
export class PayoutMapper {
    ruleToDomain(model: PayoutRuleModel): PayoutRule {
        return new PayoutRule({
            id: PayoutRuleId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            memberId: ClinicMemberId.from(model.memberId),
            procedureId: model.procedureId,
            insurancePlanId: model.insurancePlanId,
            kind: toEnum(PayoutRuleKind, model.kind),
            percentBps: model.percentBps,
            fixedCents: model.fixedCents,
            basis: toEnum(PayoutBasis, model.basis),
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: null,
        });
    }

    ruleToPersistence(entity: PayoutRule): PayoutRuleModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            memberId: entity.memberId.toString(),
            procedureId: entity.procedureId,
            insurancePlanId: entity.insurancePlanId,
            kind: entity.kind,
            percentBps: entity.percentBps,
            fixedCents: entity.fixedCents,
            basis: entity.basis,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }

    toDomain(model: ProfessionalPayoutWithItemsModel): ProfessionalPayout {
        return new ProfessionalPayout({
            id: ProfessionalPayoutId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            memberId: ClinicMemberId.from(model.memberId),
            period: model.period,
            status: toEnum(ProfessionalPayoutStatus, model.status),
            totalCents: model.totalCents,
            entryId: model.entryId ? FinancialEntryId.from(model.entryId) : null,
            closedByMemberId: ClinicMemberId.from(model.closedByMemberId),
            closedAt: model.closedAt,
            canceledAt: model.canceledAt,
            items: model.items
                .map((item) => ({
                    appointmentId: item.appointmentId,
                    description: item.description,
                    occurredAt: item.occurredAt,
                    baseCents: item.baseCents,
                    amountCents: item.amountCents,
                    ruleSummary: item.ruleSummary,
                }))
                .toSorted((first, second) => first.occurredAt.getTime() - second.occurredAt.getTime()),
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: null,
        });
    }

    toPersistence(entity: ProfessionalPayout): PrismaClient.ProfessionalPayout {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            memberId: entity.memberId.toString(),
            period: entity.period,
            status: entity.status,
            totalCents: entity.totalCents,
            entryId: entity.entryId?.toString() ?? null,
            closedByMemberId: entity.closedByMemberId.toString(),
            closedAt: entity.closedAt,
            canceledAt: entity.canceledAt,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }
}
