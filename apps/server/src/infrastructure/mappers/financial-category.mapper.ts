import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {ClinicId} from '@domain/clinic/entities';
import {FinancialCategory, FinancialCategoryId, FinancialCategoryKind} from '@domain/financial-entry/entities';

export type FinancialCategoryModel = PrismaClient.FinancialCategory;

@Injectable()
export class FinancialCategoryMapper {
    toDomain(model: FinancialCategoryModel): FinancialCategory {
        return new FinancialCategory({
            id: FinancialCategoryId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            name: model.name,
            kind: toEnum(FinancialCategoryKind, model.kind),
            active: model.active,
            isSystem: model.isSystem,
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: null,
        });
    }

    toPersistence(entity: FinancialCategory): FinancialCategoryModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            name: entity.name,
            kind: entity.kind,
            active: entity.active,
            isSystem: entity.isSystem,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }
}
