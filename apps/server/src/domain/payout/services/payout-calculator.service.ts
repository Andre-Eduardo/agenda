import {Injectable} from '@nestjs/common';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {PayoutBasis, type PayoutItem, type PayoutRule, periodRange} from '@domain/payout/entities';
import {PayoutRepository, type PayoutSource} from '@domain/payout/payout.repository';

/** A regra mais específica que vale para o atendimento. */
export function ruleFor(rules: readonly PayoutRule[], source: PayoutSource): PayoutRule | null {
    let best: PayoutRule | null = null;
    let bestScore = -1;

    for (const rule of rules) {
        const score = rule.specificity(source);

        if (score !== null && score > bestScore) {
            best = rule;
            bestScore = score;
        }
    }

    return best;
}

export function payoutItems(rules: readonly PayoutRule[], sources: readonly PayoutSource[]): PayoutItem[] {
    return sources
        .filter((source) => source.receivedCents !== 0)
        .map((source) => {
            const rule = ruleFor(rules, source);
            const baseCents =
                rule?.basis === PayoutBasis.NET ? source.receivedCents - source.feeCents : source.receivedCents;
            const share = source.fullCents > 0 ? source.receivedCents / source.fullCents : 0;

            return {
                appointmentId: source.appointmentId,
                description: source.description,
                occurredAt: source.occurredAt,
                baseCents,
                amountCents: rule === null ? 0 : rule.amountFor(baseCents, share),
                ruleSummary: rule === null ? 'Sem regra de repasse' : rule.summary(),
            };
        })
        .toSorted((first, second) => first.occurredAt.getTime() - second.occurredAt.getTime());
}

/**
 * Repasse do mês por regime de caixa: entra o que foi de fato recebido no mês (convênio
 * pelo valor pago, já sem glosa), e sessões de pacote/assinatura pelo valor proporcional.
 */
@Injectable()
export class PayoutCalculator {
    constructor(private readonly payoutRepository: PayoutRepository) {}

    async compute(clinicId: ClinicId, memberId: ClinicMemberId, period: string): Promise<PayoutItem[]> {
        const {from, to} = periodRange(period);
        const [rules, sources] = await Promise.all([
            this.payoutRepository.listRules(clinicId, memberId),
            this.payoutRepository.sources(clinicId, memberId, from, to),
        ]);

        return payoutItems(rules, sources);
    }
}
