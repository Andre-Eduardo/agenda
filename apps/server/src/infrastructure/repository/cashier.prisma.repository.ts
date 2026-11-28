import {randomUUID} from 'node:crypto';
import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import type {PaginatedList} from '@domain/@shared/repository';
import {CashierListFilter, CashierRepository} from '@domain/cashier/cashier.repository';
import type {Cashier, CashierId} from '@domain/cashier/entities';
import {CashierStatus} from '@domain/cashier/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {AccountMovement} from '@domain/financial-entry/entities';
import {CashierMapper} from '@infrastructure/mappers/cashier.mapper';
import {FinancialEntryMapper} from '@infrastructure/mappers/financial-entry.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class CashierPrismaRepository extends PrismaRepository implements CashierRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: CashierMapper,
        private readonly entryMapper: FinancialEntryMapper
    ) {
        super(prismaProvider);
    }

    async findById(id: CashierId): Promise<Cashier | null> {
        const row = await this.prisma.cashier.findUnique({where: {id: id.toString()}, include: {closingLines: true}});

        return row === null ? null : this.mapper.toDomain(row);
    }

    async findOpenByOperator(clinicId: ClinicId, operatorMemberId: ClinicMemberId): Promise<Cashier | null> {
        const row = await this.prisma.cashier.findFirst({
            where: {
                clinicId: clinicId.toString(),
                operatorMemberId: operatorMemberId.toString(),
                status: CashierStatus.OPEN,
            },
            include: {closingLines: true},
        });

        return row === null ? null : this.mapper.toDomain(row);
    }

    async list(filter: CashierListFilter, page: number, pageSize: number): Promise<PaginatedList<Cashier>> {
        const where: PrismaClient.Prisma.CashierWhereInput = {
            clinicId: filter.clinicId.toString(),
            operatorMemberId: filter.operatorMemberId?.toString(),
            status: filter.status,
            businessDate: {gte: filter.from, lte: filter.to},
        };
        const [rows, totalCount] = await Promise.all([
            this.prisma.cashier.findMany({
                where,
                include: {closingLines: true},
                orderBy: [{openedAt: 'desc'}],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.cashier.count({where}),
        ]);

        return {data: rows.map((row) => this.mapper.toDomain(row)), totalCount};
    }

    async movements(id: CashierId): Promise<AccountMovement[]> {
        const rows = await this.prisma.accountMovement.findMany({
            where: {cashierId: id.toString()},
            orderBy: [{movedAt: 'asc'}, {createdAt: 'asc'}],
        });

        return rows.map((row) => this.entryMapper.movementToDomain(row));
    }

    async save(cashier: Cashier): Promise<void> {
        const data = this.mapper.toPersistence(cashier);
        const movements = cashier
            .takePendingMovements()
            .map((movement) => this.entryMapper.movementToPersistence(movement));

        await this.prisma.cashier.upsert({where: {id: data.id}, create: data, update: data});

        if (cashier.closingLines.length > 0) {
            await this.prisma.cashierClosingLine.deleteMany({where: {cashierId: data.id}});
            await this.prisma.cashierClosingLine.createMany({
                data: cashier.closingLines.map((line) => ({id: randomUUID(), cashierId: data.id, ...line})),
            });
        }

        if (movements.length > 0) {
            await this.prisma.accountMovement.createMany({data: movements});
        }
    }
}
