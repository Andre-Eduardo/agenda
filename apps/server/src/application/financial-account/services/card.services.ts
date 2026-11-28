import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {
    CardFeeRuleDto,
    CardReceivableDto,
    CreateCardFeeRuleDto,
    ListCardReceivablesDto,
    PaginatedCardReceivablesDto,
    SettleCardReceivablesDto,
    UpdateCardFeeRuleDto,
} from '@application/financial-account/dtos';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {brlFromCents} from '@domain/appointment-payment/brl';
import {FinancialAccountType} from '@domain/financial-account/entities';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import {CardRepository} from '@domain/financial-entry/card.repository';
import {type AccountMovement, CardExceptions, CardFeeRule, type CardFeeRuleId} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FinancialLedger} from '@domain/financial-entry/services';

function bpsOf(percent: number): number {
    return Math.round(percent * 100);
}

async function accountNames(repository: FinancialAccountRepository, actor: Actor): Promise<Map<string, string>> {
    const accounts = await repository.findByClinicId(actor.clinicId);

    return new Map(accounts.map((account) => [account.id.toString(), account.name]));
}

async function loadRule(repository: CardRepository, actor: Actor, id: CardFeeRuleId): Promise<CardFeeRule> {
    const rule = await repository.findRuleById(id);

    if (rule === null || !rule.clinicId.equals(actor.clinicId)) {
        throw new ResourceNotFoundException(CardExceptions.rule_not_found, id.toString());
    }

    return rule;
}

@Injectable()
export class ListCardFeeRulesService implements ApplicationService<void, CardFeeRuleDto[]> {
    constructor(
        private readonly cardRepository: CardRepository,
        private readonly financialAccountRepository: FinancialAccountRepository
    ) {}

    async execute({actor}: Command<void>): Promise<CardFeeRuleDto[]> {
        const [rules, names] = await Promise.all([
            this.cardRepository.listRules(actor.clinicId),
            accountNames(this.financialAccountRepository, actor),
        ]);

        return rules.map((rule) => new CardFeeRuleDto(rule, names.get(rule.accountId.toString()) ?? null));
    }
}

/** Cadastra a taxa de uma maquininha para uma forma e número de parcelas. */
@Injectable()
export class CreateCardFeeRuleService implements ApplicationService<CreateCardFeeRuleDto, CardFeeRuleDto> {
    constructor(
        private readonly cardRepository: CardRepository,
        private readonly financialLedger: FinancialLedger
    ) {}

    async execute({actor, payload}: Command<CreateCardFeeRuleDto>): Promise<CardFeeRuleDto> {
        const account = await this.financialLedger.accountOfClinic(actor.clinicId, payload.accountId);

        if (account.type !== FinancialAccountType.CARD_MACHINE) {
            throw new PreconditionException(CardExceptions.card_account_required);
        }

        if ((await this.cardRepository.findRule(account.id, payload.paymentMethod, payload.installments)) !== null) {
            throw new PreconditionException(CardExceptions.rule_exists);
        }

        const rule = CardFeeRule.create({
            clinicId: actor.clinicId,
            accountId: account.id,
            paymentMethod: payload.paymentMethod,
            installments: payload.installments,
            feeBps: bpsOf(payload.feePercent),
            settlementDays: payload.settlementDays,
        });

        await this.cardRepository.saveRule(rule);

        return new CardFeeRuleDto(rule, account.name);
    }
}

@Injectable()
export class UpdateCardFeeRuleService implements ApplicationService<
    UpdateCardFeeRuleDto & {id: CardFeeRuleId},
    CardFeeRuleDto
> {
    constructor(
        private readonly cardRepository: CardRepository,
        private readonly financialAccountRepository: FinancialAccountRepository
    ) {}

    async execute({actor, payload}: Command<UpdateCardFeeRuleDto & {id: CardFeeRuleId}>): Promise<CardFeeRuleDto> {
        const rule = await loadRule(this.cardRepository, actor, payload.id);

        rule.change({feeBps: bpsOf(payload.feePercent), settlementDays: payload.settlementDays});
        await this.cardRepository.saveRule(rule);

        const names = await accountNames(this.financialAccountRepository, actor);

        return new CardFeeRuleDto(rule, names.get(rule.accountId.toString()) ?? null);
    }
}

/** Remove a taxa: os próximos recebimentos não descontam nada. Os já feitos continuam como estão. */
@Injectable()
export class DeleteCardFeeRuleService implements ApplicationService<{id: CardFeeRuleId}, void> {
    constructor(private readonly cardRepository: CardRepository) {}

    async execute({actor, payload}: Command<{id: CardFeeRuleId}>): Promise<void> {
        const rule = await loadRule(this.cardRepository, actor, payload.id);

        await this.cardRepository.deleteRule(rule.id);
    }
}

/** Parcelas que a adquirente vai (ou já foi) depositar, por data prevista. */
@Injectable()
export class ListCardReceivablesService implements ApplicationService<
    ListCardReceivablesDto,
    PaginatedCardReceivablesDto
> {
    constructor(
        private readonly cardRepository: CardRepository,
        private readonly financialAccountRepository: FinancialAccountRepository
    ) {}

    async execute({actor, payload}: Command<ListCardReceivablesDto>): Promise<PaginatedCardReceivablesDto> {
        const {page, pageSize, ...filter} = payload;
        const [result, names] = await Promise.all([
            this.cardRepository.listReceivables({clinicId: actor.clinicId, ...filter}, page, pageSize),
            accountNames(this.financialAccountRepository, actor),
        ]);

        return {
            data: result.data.map(
                (receivable) => new CardReceivableDto(receivable, names.get(receivable.accountId.toString()) ?? null)
            ),
            totalCount: result.totalCount,
            totalNetBrl: brlFromCents(result.totalNetCents),
        };
    }
}

/** Baixa do depósito da adquirente: o líquido passa da maquininha para o banco. */
@Injectable()
export class SettleCardReceivablesService implements ApplicationService<
    SettleCardReceivablesDto,
    CardReceivableDto[]
> {
    constructor(
        private readonly cardRepository: CardRepository,
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialAccountRepository: FinancialAccountRepository,
        private readonly financialLedger: FinancialLedger
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<SettleCardReceivablesDto>): Promise<CardReceivableDto[]> {
        const receivables = await this.cardRepository.findReceivablesByIds(payload.receivableIds);

        if (
            receivables.length !== payload.receivableIds.length ||
            receivables.some((receivable) => !receivable.clinicId.equals(actor.clinicId))
        ) {
            throw new ResourceNotFoundException(CardExceptions.receivable_not_found);
        }

        const destination = payload.destinationAccountId
            ? await this.financialLedger.accountOfClinic(actor.clinicId, payload.destinationAccountId)
            : await this.financialLedger.defaultAccount(actor.clinicId, FinancialAccountType.BANK);
        if (receivables.some((receivable) => receivable.accountId.equals(destination.id))) {
            throw new PreconditionException(CardExceptions.same_account);
        }

        const now = payload.settledAt ?? new Date();
        const movements: AccountMovement[] = receivables.flatMap((receivable) =>
            receivable.settle(destination.id, actor.clinicMemberId, now)
        );

        await this.cardRepository.saveReceivables(receivables);
        await this.financialEntryRepository.saveMovements(movements);

        const names = await accountNames(this.financialAccountRepository, actor);

        return receivables.map(
            (receivable) => new CardReceivableDto(receivable, names.get(receivable.accountId.toString()) ?? null)
        );
    }
}
