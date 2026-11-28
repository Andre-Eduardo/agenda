import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import type {PaginatedList} from '@domain/@shared/repository';
import type {PaymentMethod} from '@domain/appointment-payment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import {CardReceivableFilter, CardRepository} from '@domain/financial-entry/card.repository';
import type {
    AccountMovementId,
    CardFeeRule,
    CardFeeRuleId,
    CardReceivable,
    CardReceivableId,
} from '@domain/financial-entry/entities';
import {CardMapper} from '@infrastructure/mappers/card.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class CardPrismaRepository extends PrismaRepository implements CardRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: CardMapper
    ) {
        super(prismaProvider);
    }

    async findRuleById(id: CardFeeRuleId): Promise<CardFeeRule | null> {
        const row = await this.prisma.cardFeeRule.findUnique({where: {id: id.toString()}});

        return row === null ? null : this.mapper.ruleToDomain(row);
    }

    async findRule(
        accountId: FinancialAccountId,
        method: PaymentMethod,
        installments: number
    ): Promise<CardFeeRule | null> {
        const row = await this.prisma.cardFeeRule.findUnique({
            where: {
                card_fee_rule_account_method_installments_key: {
                    accountId: accountId.toString(),
                    paymentMethod: method,
                    installments,
                },
            },
        });

        return row === null ? null : this.mapper.ruleToDomain(row);
    }

    async listRules(clinicId: ClinicId): Promise<CardFeeRule[]> {
        const rows = await this.prisma.cardFeeRule.findMany({
            where: {clinicId: clinicId.toString()},
            orderBy: [{accountId: 'asc'}, {paymentMethod: 'asc'}, {installments: 'asc'}],
        });

        return rows.map((row) => this.mapper.ruleToDomain(row));
    }

    async saveRule(rule: CardFeeRule): Promise<void> {
        const data = this.mapper.ruleToPersistence(rule);

        await this.prisma.cardFeeRule.upsert({where: {id: data.id}, create: data, update: data});
    }

    async deleteRule(id: CardFeeRuleId): Promise<void> {
        await this.prisma.cardFeeRule.delete({where: {id: id.toString()}});
    }

    async findReceivablesByIds(ids: CardReceivableId[]): Promise<CardReceivable[]> {
        const rows = await this.prisma.cardReceivable.findMany({where: {id: {in: ids.map((id) => id.toString())}}});

        return rows.map((row) => this.mapper.receivableToDomain(row));
    }

    async findReceivablesByPayments(paymentMovementIds: AccountMovementId[]): Promise<CardReceivable[]> {
        if (paymentMovementIds.length === 0) return [];

        const rows = await this.prisma.cardReceivable.findMany({
            where: {paymentMovementId: {in: paymentMovementIds.map((id) => id.toString())}},
        });

        return rows.map((row) => this.mapper.receivableToDomain(row));
    }

    async listReceivables(
        filter: CardReceivableFilter,
        page: number,
        pageSize: number
    ): Promise<PaginatedList<CardReceivable> & {totalNetCents: number}> {
        const where: PrismaClient.Prisma.CardReceivableWhereInput = {
            clinicId: filter.clinicId.toString(),
            status: filter.status,
            accountId: filter.accountId?.toString(),
            expectedAt: {gte: filter.from, lte: filter.to},
        };
        const [rows, totalCount, sum] = await Promise.all([
            this.prisma.cardReceivable.findMany({
                where,
                orderBy: [{expectedAt: 'asc'}, {installmentNumber: 'asc'}],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prisma.cardReceivable.count({where}),
            this.prisma.cardReceivable.aggregate({where, _sum: {netCents: true}}),
        ]);

        return {
            data: rows.map((row) => this.mapper.receivableToDomain(row)),
            totalCount,
            totalNetCents: sum._sum.netCents ?? 0,
        };
    }

    async saveReceivables(receivables: CardReceivable[]): Promise<void> {
        for (const receivable of receivables) {
            const data = this.mapper.receivableToPersistence(receivable);

            await this.prisma.cardReceivable.upsert({where: {id: data.id}, create: data, update: data});
        }
    }
}
