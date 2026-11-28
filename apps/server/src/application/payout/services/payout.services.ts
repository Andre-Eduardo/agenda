import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {
    ClosePayoutDto,
    CreatePayoutRuleDto,
    ListPayoutRulesDto,
    ListPayoutsDto,
    PayoutPreviewDto,
    PayoutRuleDto,
    PreviewPayoutDto,
    ProfessionalPayoutDto,
    UpdatePayoutRuleDto,
} from '@application/payout/dtos';
import type {Actor} from '@domain/@shared/actor';
import {
    AccessDeniedException,
    AccessDeniedReason,
    PreconditionException,
    ResourceNotFoundException,
} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import {PayoutPermission} from '@domain/auth';
import {Authorizer} from '@domain/auth/authorizer';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {
    FinancialCategoryKind,
    FinancialEntry,
    FinancialEntryDirection,
    FinancialEntryOriginType,
} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {FinancialCategoryCatalog, SYSTEM_CATEGORY} from '@domain/financial-entry/services';
import {
    PayoutExceptions,
    PayoutRule,
    type PayoutRuleId,
    PayoutRuleKind,
    ProfessionalPayout,
    type ProfessionalPayoutId,
    periodRange,
} from '@domain/payout/entities';
import {PayoutRepository} from '@domain/payout/payout.repository';
import {PayoutCalculator} from '@domain/payout/services';

/** Membro da clínica, ou 404. */
async function memberOfClinic(
    repository: ClinicMemberRepository,
    actor: Actor,
    memberId: ClinicMemberId
): Promise<string | null> {
    const member = await repository.findById(memberId);

    if (member === null || !member.clinicId.equals(actor.clinicId)) {
        throw new ResourceNotFoundException('clinic_member.not_found', memberId.toString());
    }

    const names = await repository.findDisplayNamesByIds(actor.clinicId, [memberId]);

    return names.get(memberId.toString()) ?? member.displayName;
}

/** Quem não gerencia repasses só vê o próprio. */
async function assertCanSee(authorizer: Authorizer, actor: Actor, memberId: ClinicMemberId): Promise<void> {
    if (memberId.equals(actor.clinicMemberId)) return;

    if (await authorizer.validate(actor.clinicMemberId, actor.userId, PayoutPermission.MANAGE)) return;

    throw new AccessDeniedException(PayoutExceptions.not_professional, AccessDeniedReason.NOT_ALLOWED);
}

function ruleValues(payload: UpdatePayoutRuleDto): Pick<PayoutRule, 'kind' | 'percentBps' | 'fixedCents' | 'basis'> {
    return {
        kind: payload.kind,
        percentBps: payload.kind === PayoutRuleKind.PERCENT ? Math.round((payload.percent ?? -1) * 100) : null,
        fixedCents: payload.kind === PayoutRuleKind.FIXED ? centsFromBrl(payload.fixedBrl ?? -1) : null,
        basis: payload.basis,
    };
}

@Injectable()
export class ListPayoutRulesService implements ApplicationService<ListPayoutRulesDto, PayoutRuleDto[]> {
    constructor(private readonly payoutRepository: PayoutRepository) {}

    async execute({actor, payload}: Command<ListPayoutRulesDto>): Promise<PayoutRuleDto[]> {
        const rules = await this.payoutRepository.listRules(actor.clinicId, payload.memberId);

        return rules.map((rule) => new PayoutRuleDto(rule));
    }
}

@Injectable()
export class CreatePayoutRuleService implements ApplicationService<CreatePayoutRuleDto, PayoutRuleDto> {
    constructor(
        private readonly payoutRepository: PayoutRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository
    ) {}

    async execute({actor, payload}: Command<CreatePayoutRuleDto>): Promise<PayoutRuleDto> {
        await memberOfClinic(this.clinicMemberRepository, actor, payload.memberId);

        const scope = {procedureId: payload.procedureId ?? null, insurancePlanId: payload.insurancePlanId ?? null};
        const existing = await this.payoutRepository.listRules(actor.clinicId, payload.memberId);

        if (
            existing.some(
                (rule) => rule.procedureId === scope.procedureId && rule.insurancePlanId === scope.insurancePlanId
            )
        ) {
            throw new PreconditionException(PayoutExceptions.rule_exists);
        }

        const rule = PayoutRule.create({
            clinicId: actor.clinicId,
            memberId: payload.memberId,
            ...scope,
            ...ruleValues(payload),
        });

        await this.payoutRepository.saveRule(rule);

        return new PayoutRuleDto(rule);
    }
}

async function loadRule(repository: PayoutRepository, actor: Actor, id: PayoutRuleId): Promise<PayoutRule> {
    const rule = await repository.findRuleById(id);

    if (rule === null || !rule.clinicId.equals(actor.clinicId)) {
        throw new ResourceNotFoundException(PayoutExceptions.rule_not_found, id.toString());
    }

    return rule;
}

@Injectable()
export class UpdatePayoutRuleService implements ApplicationService<
    UpdatePayoutRuleDto & {id: PayoutRuleId},
    PayoutRuleDto
> {
    constructor(private readonly payoutRepository: PayoutRepository) {}

    async execute({actor, payload}: Command<UpdatePayoutRuleDto & {id: PayoutRuleId}>): Promise<PayoutRuleDto> {
        const rule = await loadRule(this.payoutRepository, actor, payload.id);

        rule.change(ruleValues(payload));
        await this.payoutRepository.saveRule(rule);

        return new PayoutRuleDto(rule);
    }
}

@Injectable()
export class DeletePayoutRuleService implements ApplicationService<{id: PayoutRuleId}> {
    constructor(private readonly payoutRepository: PayoutRepository) {}

    async execute({actor, payload}: Command<{id: PayoutRuleId}>): Promise<void> {
        const rule = await loadRule(this.payoutRepository, actor, payload.id);

        await this.payoutRepository.deleteRule(rule.id);
    }
}

/** Prévia do repasse do mês, sem gravar nada. */
@Injectable()
export class PreviewPayoutService implements ApplicationService<PreviewPayoutDto, PayoutPreviewDto> {
    constructor(
        private readonly payoutRepository: PayoutRepository,
        private readonly payoutCalculator: PayoutCalculator,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly authorizer: Authorizer
    ) {}

    async execute({actor, payload}: Command<PreviewPayoutDto>): Promise<PayoutPreviewDto> {
        await assertCanSee(this.authorizer, actor, payload.memberId);

        const memberName = await memberOfClinic(this.clinicMemberRepository, actor, payload.memberId);
        const [items, closed] = await Promise.all([
            this.payoutCalculator.compute(actor.clinicId, payload.memberId, payload.period),
            this.payoutRepository.findClosed(actor.clinicId, payload.memberId, payload.period),
        ]);

        return new PayoutPreviewDto({
            memberId: payload.memberId.toString(),
            memberName,
            period: payload.period,
            items: closed?.items ?? items,
            closedPayoutId: closed?.id.toString() ?? null,
        });
    }
}

/**
 * Fecha o repasse de um mês já encerrado: grava os itens e lança o valor em contas a
 * pagar (origem PAYOUT), para ser pago como qualquer despesa.
 */
@Injectable()
export class ClosePayoutService implements ApplicationService<ClosePayoutDto, ProfessionalPayoutDto> {
    constructor(
        private readonly payoutRepository: PayoutRepository,
        private readonly payoutCalculator: PayoutCalculator,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialCategoryCatalog: FinancialCategoryCatalog
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<ClosePayoutDto>): Promise<ProfessionalPayoutDto> {
        const memberName = await memberOfClinic(this.clinicMemberRepository, actor, payload.memberId);
        const {to} = periodRange(payload.period);

        if (to.getTime() > Date.now()) {
            throw new PreconditionException(PayoutExceptions.period_not_over);
        }

        if ((await this.payoutRepository.findClosed(actor.clinicId, payload.memberId, payload.period)) !== null) {
            throw new PreconditionException(PayoutExceptions.already_closed);
        }

        const items = await this.payoutCalculator.compute(actor.clinicId, payload.memberId, payload.period);
        const payout = ProfessionalPayout.close({
            clinicId: actor.clinicId,
            memberId: payload.memberId,
            period: payload.period,
            items,
            closedByMemberId: actor.clinicMemberId,
        });

        if (payout.totalCents > 0) {
            const category = await this.financialCategoryCatalog.system(
                actor.clinicId,
                FinancialCategoryKind.EXPENSE,
                SYSTEM_CATEGORY.payouts
            );
            const entry = FinancialEntry.open({
                clinicId: actor.clinicId,
                direction: FinancialEntryDirection.PAYABLE,
                originType: FinancialEntryOriginType.PAYOUT,
                originId: payout.id.toString(),
                description: `Repasse ${payload.period}${memberName ? ` · ${memberName}` : ''}`,
                amountCents: payout.totalCents,
                competencyDate: periodRange(payload.period).from,
                dueDate: to,
                categoryId: category.id,
                counterparty: memberName,
                createdByMemberId: actor.clinicMemberId,
            });

            await this.financialEntryRepository.save(entry);
            payout.attachEntry(entry.id);
        }

        await this.payoutRepository.save(payout);

        return new ProfessionalPayoutDto(payout, memberName, 0);
    }
}

async function payoutDtos(
    payouts: ProfessionalPayout[],
    actor: Actor,
    members: ClinicMemberRepository,
    entries: FinancialEntryRepository
): Promise<ProfessionalPayoutDto[]> {
    const names = await members.findDisplayNamesByIds(
        actor.clinicId,
        payouts.map((payout) => payout.memberId)
    );

    return Promise.all(
        payouts.map(async (payout) => {
            const entry = payout.entryId ? await entries.findById(payout.entryId) : null;

            return new ProfessionalPayoutDto(
                payout,
                names.get(payout.memberId.toString()) ?? null,
                entry?.receivedCents() ?? 0
            );
        })
    );
}

/** Repasses fechados; quem não gerencia vê só os próprios. */
@Injectable()
export class ListPayoutsService implements ApplicationService<ListPayoutsDto, ProfessionalPayoutDto[]> {
    constructor(
        private readonly payoutRepository: PayoutRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly authorizer: Authorizer
    ) {}

    async execute({actor, payload}: Command<ListPayoutsDto>): Promise<ProfessionalPayoutDto[]> {
        const manager = await this.authorizer.validate(actor.clinicMemberId, actor.userId, PayoutPermission.MANAGE);
        const memberId = manager ? payload.memberId : actor.clinicMemberId;
        const payouts = await this.payoutRepository.list({clinicId: actor.clinicId, memberId, period: payload.period});

        return payoutDtos(payouts, actor, this.clinicMemberRepository, this.financialEntryRepository);
    }
}

async function loadPayout(
    repository: PayoutRepository,
    actor: Actor,
    id: ProfessionalPayoutId
): Promise<ProfessionalPayout> {
    const payout = await repository.findById(id);

    if (payout === null || !payout.clinicId.equals(actor.clinicId)) {
        throw new ResourceNotFoundException(PayoutExceptions.not_found, id.toString());
    }

    return payout;
}

@Injectable()
export class GetPayoutService implements ApplicationService<{id: ProfessionalPayoutId}, ProfessionalPayoutDto> {
    constructor(
        private readonly payoutRepository: PayoutRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly authorizer: Authorizer
    ) {}

    async execute({actor, payload}: Command<{id: ProfessionalPayoutId}>): Promise<ProfessionalPayoutDto> {
        const payout = await loadPayout(this.payoutRepository, actor, payload.id);

        await assertCanSee(this.authorizer, actor, payout.memberId);

        const [dto] = await payoutDtos([payout], actor, this.clinicMemberRepository, this.financialEntryRepository);

        return dto;
    }
}

/** Desfaz o fechamento enquanto nada foi pago: cancela o a pagar e libera o mês para fechar de novo. */
@Injectable()
export class CancelPayoutService implements ApplicationService<{id: ProfessionalPayoutId}, ProfessionalPayoutDto> {
    constructor(
        private readonly payoutRepository: PayoutRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly financialEntryRepository: FinancialEntryRepository
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<{id: ProfessionalPayoutId}>): Promise<ProfessionalPayoutDto> {
        const payout = await loadPayout(this.payoutRepository, actor, payload.id);
        const entry = payout.entryId ? await this.financialEntryRepository.findById(payout.entryId) : null;

        if (entry !== null) {
            if (entry.movements.length > 0) {
                throw new PreconditionException(PayoutExceptions.cannot_cancel);
            }

            entry.cancel();
            await this.financialEntryRepository.save(entry);
        }

        payout.cancel();
        await this.payoutRepository.save(payout);

        const [dto] = await payoutDtos([payout], actor, this.clinicMemberRepository, this.financialEntryRepository);

        return dto;
    }
}
