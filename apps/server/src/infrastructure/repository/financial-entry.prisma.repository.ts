import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import type {PaginatedList} from '@domain/@shared/repository';
import type {AppointmentPaymentId} from '@domain/appointment-payment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {
    AccountMovement,
    AccountMovementCategory,
    FinancialEntry,
    FinancialEntryId,
    FinancialEntryOriginType,
} from '@domain/financial-entry/entities';
import {
    AccountStatementFilter,
    FinancialEntryFilter,
    FinancialEntryRepository,
    MovementFilter,
} from '@domain/financial-entry/financial-entry.repository';
import {FinancialEntryMapper} from '@infrastructure/mappers/financial-entry.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

const WITH_MOVEMENTS = {movements: {orderBy: [{movedAt: 'asc'}, {createdAt: 'asc'}]}} satisfies PrismaClient.Prisma.FinancialEntryInclude;

@Injectable()
export class FinancialEntryPrismaRepository extends PrismaRepository implements FinancialEntryRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: FinancialEntryMapper
    ) {
        super(prismaProvider);
    }

    async findById(id: FinancialEntryId): Promise<FinancialEntry | null> {
        const entry = await this.prisma.financialEntry.findUnique({where: {id: id.toString()}, include: WITH_MOVEMENTS});

        return entry === null ? null : this.mapper.toDomain(entry);
    }

    async findByAppointmentPaymentId(appointmentPaymentId: AppointmentPaymentId): Promise<FinancialEntry | null> {
        const entry = await this.prisma.financialEntry.findUnique({
            where: {appointmentPaymentId: appointmentPaymentId.toString()},
            include: WITH_MOVEMENTS,
        });

        return entry === null ? null : this.mapper.toDomain(entry);
    }

    async findByOrigin(originType: FinancialEntryOriginType, originId: string): Promise<FinancialEntry[]> {
        const entries = await this.prisma.financialEntry.findMany({
            where: {originType, originId},
            include: WITH_MOVEMENTS,
            orderBy: [{competencyDate: 'asc'}],
        });

        return entries.map((entry) => this.mapper.toDomain(entry));
    }

    async search(filter: FinancialEntryFilter, page: number, pageSize: number): Promise<PaginatedList<FinancialEntry>> {
        const range = {gte: filter.from, lte: filter.to};
        const where: PrismaClient.Prisma.FinancialEntryWhereInput = {
            clinicId: filter.clinicId.toString(),
            direction: filter.direction,
            originType: filter.originTypes ? {in: filter.originTypes} : undefined,
            categoryId: filter.categoryId?.toString(),
            canceledAt: filter.includeCanceled === true ? undefined : null,
            AND: [
                filter.from || filter.to
                    ? {OR: [{dueDate: range}, {dueDate: null, competencyDate: range}]}
                    : {},
                filter.search
                    ? {
                          OR: [
                              {description: {contains: filter.search, mode: 'insensitive'}},
                              {counterparty: {contains: filter.search, mode: 'insensitive'}},
                          ],
                      }
                    : {},
            ],
        };

        if (filter.openOnly === true) {
            // Quitado é derivado dos movimentos; filtra em memória e pagina depois.
            const rows = await this.prisma.financialEntry.findMany({
                where,
                include: WITH_MOVEMENTS,
                orderBy: [{dueDate: 'asc'}, {competencyDate: 'asc'}, {createdAt: 'asc'}],
            });
            const open = rows.map((row) => this.mapper.toDomain(row)).filter((entry) => !entry.isSettled());

            return {data: open.slice((page - 1) * pageSize, page * pageSize), totalCount: open.length};
        }

        const [rows, totalCount] = await Promise.all([
            this.prisma.financialEntry.findMany({
                where,
                include: WITH_MOVEMENTS,
                orderBy: [{dueDate: 'asc'}, {competencyDate: 'asc'}, {createdAt: 'asc'}],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.financialEntry.count({where}),
        ]);

        return {data: rows.map((row) => this.mapper.toDomain(row)), totalCount};
    }

    async save(entry: FinancialEntry): Promise<void> {
        const data = this.mapper.toPersistence(entry);
        const movements = entry.takePendingMovements().map((movement) => this.mapper.movementToPersistence(movement));

        await this.prisma.financialEntry.upsert({where: {id: data.id}, create: data, update: data});

        if (movements.length > 0) {
            await this.prisma.accountMovement.createMany({data: movements});
        }
    }

    async saveMovements(movements: AccountMovement[]): Promise<void> {
        if (movements.length === 0) return;

        await this.prisma.accountMovement.createMany({
            data: movements.map((movement) => this.mapper.movementToPersistence(movement)),
        });
    }

    async listMovements(
        filter: AccountStatementFilter,
        page: number,
        pageSize: number
    ): Promise<{data: AccountMovement[]; total: number}> {
        const where: PrismaClient.Prisma.AccountMovementWhereInput = {
            clinicId: filter.clinicId.toString(),
            accountId: filter.accountId.toString(),
            movedAt: {gte: filter.from ?? undefined, lte: filter.to ?? undefined},
        };

        const [rows, total] = await Promise.all([
            this.prisma.accountMovement.findMany({
                where,
                orderBy: [{movedAt: 'desc'}, {createdAt: 'desc'}],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.accountMovement.count({where}),
        ]);

        return {data: rows.map((row) => this.mapper.movementToDomain(row)), total};
    }

    async movementsBetween(filter: MovementFilter): Promise<AccountMovement[]> {
        const rows = await this.prisma.accountMovement.findMany({
            where: {clinicId: filter.clinicId.toString(), movedAt: {gte: filter.from, lte: filter.to}},
            orderBy: [{movedAt: 'asc'}, {createdAt: 'asc'}],
        });

        return rows.map((row) => this.mapper.movementToDomain(row));
    }

    async signedTotalBefore(
        clinicId: ClinicId,
        before: Date,
        categories: AccountMovementCategory[]
    ): Promise<number> {
        const groups = await this.prisma.accountMovement.groupBy({
            by: ['direction'],
            where: {clinicId: clinicId.toString(), movedAt: {lt: before}, category: {in: categories}},
            _sum: {amountCents: true},
        });

        return groups.reduce(
            (total, group) => total + (group.direction === 'IN' ? 1 : -1) * (group._sum.amountCents ?? 0),
            0
        );
    }

    async findMovementsByIds(ids: string[]): Promise<AccountMovement[]> {
        if (ids.length === 0) return [];

        const rows = await this.prisma.accountMovement.findMany({where: {id: {in: ids}}});

        return rows.map((row) => this.mapper.movementToDomain(row));
    }
}
