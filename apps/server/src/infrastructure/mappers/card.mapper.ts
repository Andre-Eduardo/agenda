import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';
import {
    AccountMovementId,
    CardFeeRule,
    CardFeeRuleId,
    CardReceivable,
    CardReceivableId,
    CardReceivableStatus,
} from '@domain/financial-entry/entities';

export type CardFeeRuleModel = PrismaClient.CardFeeRule;
export type CardReceivableModel = PrismaClient.CardReceivable;

@Injectable()
export class CardMapper {
    ruleToDomain(model: CardFeeRuleModel): CardFeeRule {
        return new CardFeeRule({
            id: CardFeeRuleId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            accountId: FinancialAccountId.from(model.accountId),
            paymentMethod: toEnum(PaymentMethod, model.paymentMethod),
            installments: model.installments,
            feeBps: model.feeBps,
            settlementDays: model.settlementDays,
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: null,
        });
    }

    ruleToPersistence(entity: CardFeeRule): CardFeeRuleModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            accountId: entity.accountId.toString(),
            paymentMethod: entity.paymentMethod,
            installments: entity.installments,
            feeBps: entity.feeBps,
            settlementDays: entity.settlementDays,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }

    receivableToDomain(model: CardReceivableModel): CardReceivable {
        return new CardReceivable({
            id: CardReceivableId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            accountId: FinancialAccountId.from(model.accountId),
            paymentMovementId: AccountMovementId.from(model.paymentMovementId),
            paymentMethod: toEnum(PaymentMethod, model.paymentMethod),
            installmentNumber: model.installmentNumber,
            installmentCount: model.installmentCount,
            grossCents: model.grossCents,
            feeCents: model.feeCents,
            netCents: model.netCents,
            expectedAt: model.expectedAt,
            status: toEnum(CardReceivableStatus, model.status),
            settledAt: model.settledAt,
            destinationAccountId: model.destinationAccountId
                ? FinancialAccountId.from(model.destinationAccountId)
                : null,
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: null,
        });
    }

    receivableToPersistence(entity: CardReceivable): CardReceivableModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            accountId: entity.accountId.toString(),
            paymentMovementId: entity.paymentMovementId.toString(),
            paymentMethod: entity.paymentMethod,
            installmentNumber: entity.installmentNumber,
            installmentCount: entity.installmentCount,
            grossCents: entity.grossCents,
            feeCents: entity.feeCents,
            netCents: entity.netCents,
            expectedAt: entity.expectedAt,
            status: entity.status,
            settledAt: entity.settledAt,
            destinationAccountId: entity.destinationAccountId?.toString() ?? null,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }
}
