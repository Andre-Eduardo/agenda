import {Injectable} from '@nestjs/common';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialCategory, FinancialCategoryId, FinancialCategoryKind} from '@domain/financial-entry/entities';
import {FinancialCategoryRepository} from '@domain/financial-entry/financial-category.repository';
import {FinancialCategoryMapper} from '@infrastructure/mappers/financial-category.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class FinancialCategoryPrismaRepository extends PrismaRepository implements FinancialCategoryRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: FinancialCategoryMapper
    ) {
        super(prismaProvider);
    }

    async findById(id: FinancialCategoryId): Promise<FinancialCategory | null> {
        const row = await this.prisma.financialCategory.findUnique({where: {id: id.toString()}});

        return row === null ? null : this.mapper.toDomain(row);
    }

    async findByClinicId(clinicId: ClinicId): Promise<FinancialCategory[]> {
        const rows = await this.prisma.financialCategory.findMany({
            where: {clinicId: clinicId.toString()},
            orderBy: [{kind: 'asc'}, {name: 'asc'}],
        });

        return rows.map((row) => this.mapper.toDomain(row));
    }

    async findByName(clinicId: ClinicId, kind: FinancialCategoryKind, name: string): Promise<FinancialCategory | null> {
        const row = await this.prisma.financialCategory.findFirst({
            where: {clinicId: clinicId.toString(), kind, name: {equals: name.trim(), mode: 'insensitive'}},
        });

        return row === null ? null : this.mapper.toDomain(row);
    }

    async save(category: FinancialCategory): Promise<void> {
        const data = this.mapper.toPersistence(category);

        await this.prisma.financialCategory.upsert({where: {id: data.id}, create: data, update: data});
    }
}
