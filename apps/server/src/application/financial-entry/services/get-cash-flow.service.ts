import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CashFlowBucketDto, CashFlowDto, GetCashFlowDto} from '@application/financial-entry/dtos';
import {InvalidInputException} from '@domain/@shared/exceptions';
import {toZonedParts} from '@domain/@shared/utils/time-zone';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {CardRepository} from '@domain/financial-entry/card.repository';
import {
    AccountMovementCategory,
    AccountMovementDirection,
    CardReceivableStatus,
    FinancialEntryDirection,
    FinancialEntryExceptions,
} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';

/**
 * Entradas e saídas de verdade: troco, reforço, sangria e transferências só mudam o dinheiro
 * de lugar dentro da clínica e ficam fora do fluxo.
 */
export const CASH_FLOW_CATEGORIES: readonly AccountMovementCategory[] = [
    AccountMovementCategory.PAYMENT,
    AccountMovementCategory.REFUND,
    AccountMovementCategory.ADJUSTMENT,
    AccountMovementCategory.FEE,
];

const MAX_DAYS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;

type Totals = {
    realizedIn: number;
    realizedOut: number;
    forecastIn: number;
    forecastOut: number;
    card: number;
};

/** Fluxo de caixa: realizado (movimentos) e previsto (contas em aberto e cartão a receber). */
@Injectable()
export class GetCashFlowService implements ApplicationService<GetCashFlowDto, CashFlowDto> {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly cardRepository: CardRepository
    ) {}

    async execute({actor, payload}: Command<GetCashFlowDto>): Promise<CashFlowDto> {
        const {from, to, groupBy} = payload;

        if (to < from || to.getTime() - from.getTime() > MAX_DAYS * DAY_MS) {
            throw new InvalidInputException(FinancialEntryExceptions.invalid_period);
        }

        const keyOf = (date: Date): string => {
            const day = toZonedParts(date).date;

            return groupBy === 'month' ? day.slice(0, 7) : day;
        };

        const buckets = new Map<string, Totals>();

        for (let cursor = from.getTime(); cursor <= to.getTime(); cursor += DAY_MS) {
            const key = keyOf(new Date(cursor));

            if (!buckets.has(key))
                buckets.set(key, {realizedIn: 0, realizedOut: 0, forecastIn: 0, forecastOut: 0, card: 0});
        }

        const bucket = (date: Date): Totals | undefined => buckets.get(keyOf(date));
        const today = new Date();
        const [openingCents, movements, openEntries, receivables] = await Promise.all([
            this.financialEntryRepository.signedTotalBefore(actor.clinicId, from, [...CASH_FLOW_CATEGORIES]),
            this.financialEntryRepository.movementsBetween({clinicId: actor.clinicId, from, to}),
            this.financialEntryRepository.search({clinicId: actor.clinicId, openOnly: true, to}, 1, 100_000),
            this.cardRepository.listReceivables(
                {clinicId: actor.clinicId, status: CardReceivableStatus.PENDING, from, to},
                1,
                100_000
            ),
        ]);

        for (const movement of movements) {
            const totals = CASH_FLOW_CATEGORIES.includes(movement.category) ? bucket(movement.movedAt) : undefined;

            if (totals === undefined) continue;

            if (movement.direction === AccountMovementDirection.IN) totals.realizedIn += movement.amountCents;
            else totals.realizedOut += movement.amountCents;
        }

        let overdueIn = 0;
        let overdueOut = 0;

        for (const entry of openEntries.data) {
            const due = entry.dueDate ?? entry.competencyDate;
            const remaining = entry.remainingCents();
            const receivable = entry.direction === FinancialEntryDirection.RECEIVABLE;

            // O que venceu antes de hoje fica como atrasado, fora da previsão.
            if (toZonedParts(due).date < toZonedParts(today).date) {
                if (receivable) overdueIn += remaining;
                else overdueOut += remaining;

                continue;
            }

            const totals = due >= from ? bucket(due) : undefined;

            if (totals === undefined) continue;

            if (receivable) totals.forecastIn += remaining;
            else totals.forecastOut += remaining;
        }

        for (const receivable of receivables.data) {
            const totals = bucket(receivable.expectedAt);

            if (totals !== undefined) totals.card += receivable.netCents;
        }

        let balance = openingCents;
        const result: CashFlowBucketDto[] = [];
        const sum = {realizedIn: 0, realizedOut: 0, forecastIn: 0, forecastOut: 0};

        for (const [period, totals] of buckets) {
            const net = totals.realizedIn - totals.realizedOut + totals.forecastIn - totals.forecastOut;

            balance += net;
            sum.realizedIn += totals.realizedIn;
            sum.realizedOut += totals.realizedOut;
            sum.forecastIn += totals.forecastIn;
            sum.forecastOut += totals.forecastOut;
            result.push({
                period,
                realizedInBrl: brlFromCents(totals.realizedIn),
                realizedOutBrl: brlFromCents(totals.realizedOut),
                forecastInBrl: brlFromCents(totals.forecastIn),
                forecastOutBrl: brlFromCents(totals.forecastOut),
                cardToReceiveBrl: brlFromCents(totals.card),
                netBrl: brlFromCents(net),
                balanceBrl: brlFromCents(balance),
            });
        }

        return {
            openingBalanceBrl: brlFromCents(openingCents),
            buckets: result,
            totalRealizedInBrl: brlFromCents(sum.realizedIn),
            totalRealizedOutBrl: brlFromCents(sum.realizedOut),
            totalForecastInBrl: brlFromCents(sum.forecastIn),
            totalForecastOutBrl: brlFromCents(sum.forecastOut),
            overdueInBrl: brlFromCents(overdueIn),
            overdueOutBrl: brlFromCents(overdueOut),
        };
    }
}
