import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {Cashier, CashierId, CashierStatus} from '@domain/cashier/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialAccountId} from '@domain/financial-account/entities';

export type CashierModel = PrismaClient.Cashier;
export type CashierClosingLineModel = PrismaClient.CashierClosingLine;
export type CashierWithLinesModel = CashierModel & {closingLines: CashierClosingLineModel[]};

@Injectable()
export class CashierMapper {
    toDomain(model: CashierWithLinesModel): Cashier {
        return new Cashier({
            id: CashierId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            operatorMemberId: ClinicMemberId.from(model.operatorMemberId),
            cashAccountId: FinancialAccountId.from(model.cashAccountId),
            status: toEnum(CashierStatus, model.status),
            businessDate: model.businessDate,
            openingFloatCents: model.openingFloatCents,
            openedAt: model.openedAt,
            closedAt: model.closedAt,
            closedByMemberId: model.closedByMemberId ? ClinicMemberId.from(model.closedByMemberId) : null,
            closingNote: model.closingNote,
            reconciledAt: model.reconciledAt,
            reconciledByMemberId: model.reconciledByMemberId ? ClinicMemberId.from(model.reconciledByMemberId) : null,
            reconciliationNote: model.reconciliationNote,
            closingLines: model.closingLines.map((line) => ({
                paymentMethod: toEnum(PaymentMethod, line.paymentMethod),
                expectedCents: line.expectedCents,
                declaredCents: line.declaredCents,
            })),
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: null,
        });
    }

    toPersistence(entity: Cashier): CashierModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            operatorMemberId: entity.operatorMemberId.toString(),
            cashAccountId: entity.cashAccountId.toString(),
            status: entity.status,
            businessDate: entity.businessDate,
            openingFloatCents: entity.openingFloatCents,
            openedAt: entity.openedAt,
            closedAt: entity.closedAt,
            closedByMemberId: entity.closedByMemberId?.toString() ?? null,
            closingNote: entity.closingNote,
            reconciledAt: entity.reconciledAt,
            reconciledByMemberId: entity.reconciledByMemberId?.toString() ?? null,
            reconciliationNote: entity.reconciliationNote,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }
}
