import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {
    CreateFinancialEntryDto,
    FinancialEntryDto,
    ListFinancialEntriesDto,
    PaginatedFinancialEntriesDto,
    RefundFinancialEntryDto,
    SettleFinancialEntryDto,
    UpdateFinancialEntryDto,
} from '@application/financial-entry/dtos';
import {FinancialEntryView} from '@application/financial-entry/services/financial-entry-view';
import {PreconditionException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {brlFromCents, centsFromBrl} from '@domain/appointment-payment/brl';
import {
    FinancialCategoryKind,
    FinancialEntry,
    FinancialEntryDirection,
    FinancialEntryExceptions,
    type FinancialEntryId,
    FinancialEntryOriginType,
    FinancialSeriesKind,
    MANUAL_ORIGINS,
} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FinancialLedger, type ReceiptRequest} from '@domain/financial-entry/services';

type WithId<T> = T & {id: FinancialEntryId};

function receiptsOf(parts: SettleFinancialEntryDto['parts']): ReceiptRequest[] {
    return parts.map((part) => ({
        paymentMethod: part.paymentMethod,
        amountCents: centsFromBrl(part.amountBrl),
        accountId: part.accountId ?? null,
        installments: part.installments ?? null,
    }));
}

/** Contas a pagar e a receber, por vencimento. */
@Injectable()
export class ListFinancialEntriesService implements ApplicationService<
    ListFinancialEntriesDto,
    PaginatedFinancialEntriesDto
> {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialEntryView: FinancialEntryView
    ) {}

    async execute({actor, payload}: Command<ListFinancialEntriesDto>): Promise<PaginatedFinancialEntriesDto> {
        const filter = {
            clinicId: actor.clinicId,
            direction: payload.direction,
            originTypes: payload.originType ? [payload.originType] : undefined,
            categoryId: payload.categoryId,
            from: payload.from,
            to: payload.to,
            openOnly: payload.openOnly,
            includeCanceled: payload.includeCanceled,
            search: payload.search,
        };
        const [page, open] = await Promise.all([
            this.financialEntryRepository.search(filter, payload.page, payload.pageSize),
            this.financialEntryRepository.search({...filter, openOnly: true, includeCanceled: false}, 1, 10_000),
        ]);
        const totalRemaining = open.data.reduce((sum, entry) => sum + entry.remainingCents(), 0);

        return {
            data: await this.financialEntryView.toDtos(actor.clinicId, page.data),
            totalCount: page.totalCount,
            totalRemainingBrl: brlFromCents(totalRemaining),
        };
    }
}

@Injectable()
export class GetFinancialEntryService implements ApplicationService<{id: FinancialEntryId}, FinancialEntryDto> {
    constructor(private readonly financialEntryView: FinancialEntryView) {}

    async execute({actor, payload}: Command<{id: FinancialEntryId}>): Promise<FinancialEntryDto> {
        return this.financialEntryView.toDto(await this.financialEntryView.load(actor, payload.id));
    }
}

/**
 * Lança uma despesa (a pagar) ou receita avulsa (a receber), à vista, parcelada ou
 * recorrente. Com `settleNow`, a primeira parcela já nasce paga ou recebida.
 */
@Injectable()
export class CreateFinancialEntryService implements ApplicationService<CreateFinancialEntryDto, FinancialEntryDto[]> {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialEntryView: FinancialEntryView,
        private readonly financialLedger: FinancialLedger
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<CreateFinancialEntryDto>): Promise<FinancialEntryDto[]> {
        const payable = payload.direction === FinancialEntryDirection.PAYABLE;

        if (payload.categoryId) {
            await this.financialEntryView.category(
                actor,
                payload.categoryId,
                payable ? FinancialCategoryKind.EXPENSE : FinancialCategoryKind.INCOME
            );
        }

        const entries = FinancialEntry.openSeries({
            clinicId: actor.clinicId,
            direction: payload.direction,
            originType: payable ? FinancialEntryOriginType.EXPENSE : FinancialEntryOriginType.OTHER_INCOME,
            description: payload.description,
            amountCents: centsFromBrl(payload.amountBrl),
            competencyDate: payload.competencyDate,
            dueDate: payload.dueDate ?? null,
            categoryId: payload.categoryId ?? null,
            counterparty: payload.counterparty ?? null,
            notes: payload.notes ?? null,
            createdByMemberId: actor.clinicMemberId,
            kind: payload.series?.kind ?? FinancialSeriesKind.INSTALLMENTS,
            count: payload.series?.count ?? 1,
        });

        for (const entry of entries) {
            await this.financialEntryRepository.save(entry);
        }

        if (payload.settleNow && payload.settleNow.length > 0) {
            await this.financialLedger.receive(entries[0], receiptsOf(payload.settleNow), actor.clinicMemberId);
        }

        return this.financialEntryView.toDtos(actor.clinicId, entries);
    }
}

@Injectable()
export class UpdateFinancialEntryService implements ApplicationService<
    WithId<UpdateFinancialEntryDto>,
    FinancialEntryDto
> {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialEntryView: FinancialEntryView
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<WithId<UpdateFinancialEntryDto>>): Promise<FinancialEntryDto> {
        const entry = await this.financialEntryView.load(actor, payload.id);

        assertManual(entry);

        if (payload.categoryId) {
            const kind =
                entry.direction === FinancialEntryDirection.PAYABLE
                    ? FinancialCategoryKind.EXPENSE
                    : FinancialCategoryKind.INCOME;

            await this.financialEntryView.category(actor, payload.categoryId, kind);
        }

        entry.edit({
            description: payload.description,
            dueDate: payload.dueDate,
            categoryId: payload.categoryId,
            counterparty: payload.counterparty,
            notes: payload.notes,
        });

        if (payload.amountBrl !== undefined) entry.changeAmount(centsFromBrl(payload.amountBrl));

        await this.financialEntryRepository.save(entry);

        return this.financialEntryView.toDto(entry);
    }
}

/** Baixa: recebe um a receber ou paga um a pagar, em uma ou mais formas. */
@Injectable()
export class SettleFinancialEntryService implements ApplicationService<
    WithId<SettleFinancialEntryDto>,
    FinancialEntryDto
> {
    constructor(
        private readonly financialEntryView: FinancialEntryView,
        private readonly financialLedger: FinancialLedger
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<WithId<SettleFinancialEntryDto>>): Promise<FinancialEntryDto> {
        const entry = await this.financialEntryView.load(actor, payload.id);

        // O atendimento tem a sua própria baixa, que também atualiza o pagamento da consulta.
        if (entry.originType === FinancialEntryOriginType.APPOINTMENT) {
            throw new PreconditionException(FinancialEntryExceptions.not_manual);
        }

        await this.financialLedger.receive(entry, receiptsOf(payload.parts), actor.clinicMemberId, {
            movedAt: payload.settledAt ?? undefined,
        });

        return this.financialEntryView.toDto(entry);
    }
}

/** Estorna tudo o que foi baixado num lançamento avulso. */
@Injectable()
export class RefundFinancialEntryService implements ApplicationService<
    WithId<RefundFinancialEntryDto>,
    FinancialEntryDto
> {
    constructor(
        private readonly financialEntryView: FinancialEntryView,
        private readonly financialLedger: FinancialLedger
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<WithId<RefundFinancialEntryDto>>): Promise<FinancialEntryDto> {
        const entry = await this.financialEntryView.load(actor, payload.id);

        if (entry.originType === FinancialEntryOriginType.APPOINTMENT) {
            throw new PreconditionException(FinancialEntryExceptions.not_manual);
        }

        await this.financialLedger.refund(entry, payload.reason, actor.clinicMemberId);

        return this.financialEntryView.toDto(entry);
    }
}

/** Cancela um lançamento avulso que ainda não teve baixa. */
@Injectable()
export class CancelFinancialEntryService implements ApplicationService<{id: FinancialEntryId}, FinancialEntryDto> {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialEntryView: FinancialEntryView
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<{id: FinancialEntryId}>): Promise<FinancialEntryDto> {
        const entry = await this.financialEntryView.load(actor, payload.id);

        assertManual(entry);
        entry.cancel();
        await this.financialEntryRepository.save(entry);

        return this.financialEntryView.toDto(entry);
    }
}

function assertManual(entry: FinancialEntry): void {
    if (!MANUAL_ORIGINS.includes(entry.originType)) {
        throw new PreconditionException(FinancialEntryExceptions.not_manual);
    }
}
