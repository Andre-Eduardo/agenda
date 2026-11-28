import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PayoutBasis, PayoutRule, PayoutRuleKind, periodRange} from '@domain/payout/entities';
import type {PayoutSource} from '@domain/payout/payout.repository';
import {payoutItems, ruleFor} from '@domain/payout/services';

const clinicId = ClinicId.generate();
const memberId = ClinicMemberId.generate();

function rule(
    props: Partial<Pick<PayoutRule, 'procedureId' | 'insurancePlanId' | 'kind' | 'percentBps' | 'fixedCents' | 'basis'>>
) {
    return PayoutRule.create({
        clinicId,
        memberId,
        procedureId: null,
        insurancePlanId: null,
        kind: PayoutRuleKind.PERCENT,
        percentBps: 4_000,
        fixedCents: null,
        basis: PayoutBasis.GROSS,
        ...props,
    });
}

function source(props: Partial<PayoutSource> = {}): PayoutSource {
    return {
        appointmentId: 'a1',
        occurredAt: new Date('2026-10-10T12:00:00Z'),
        description: 'Ana · Consulta',
        procedureId: null,
        insurancePlanId: null,
        fullCents: 20_000,
        receivedCents: 20_000,
        feeCents: 600,
        ...props,
    };
}

describe('Payout calculation', () => {
    it('uses the most specific rule for the appointment', () => {
        const general = rule({});
        const procedure = rule({procedureId: 'p1', percentBps: 5_000});
        const both = rule({procedureId: 'p1', insurancePlanId: 'i1', percentBps: 3_000});

        expect(ruleFor([general, procedure, both], source({procedureId: 'p1'}))).toBe(procedure);
        expect(ruleFor([general, procedure, both], source({procedureId: 'p1', insurancePlanId: 'i1'}))).toBe(both);
        expect(ruleFor([general, procedure, both], source({procedureId: 'p2'}))).toBe(general);
    });

    it('pays a percent of what was received, gross or net of the card fee', () => {
        expect(payoutItems([rule({})], [source()])[0].amountCents).toBe(8_000);
        expect(payoutItems([rule({basis: PayoutBasis.NET})], [source()])[0]).toMatchObject({
            baseCents: 19_400,
            amountCents: 7_760,
        });
    });

    it('pays a fixed amount in proportion to what was received, and takes it back on a refund', () => {
        const fixed = rule({kind: PayoutRuleKind.FIXED, percentBps: null, fixedCents: 5_000});

        expect(payoutItems([fixed], [source({receivedCents: 10_000})])[0].amountCents).toBe(2_500);
        expect(payoutItems([fixed], [source({receivedCents: -20_000})])[0].amountCents).toBe(-5_000);
    });

    it('keeps appointments without a rule at zero and skips nothing-received ones', () => {
        const items = payoutItems([], [source(), source({appointmentId: 'a2', receivedCents: 0})]);

        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({amountCents: 0, ruleSummary: 'Sem regra de repasse'});
    });

    it('takes the month in the clinic time zone', () => {
        const {from, to} = periodRange('2026-11');

        expect(from.toISOString()).toBe('2026-11-01T03:00:00.000Z');
        expect(to.toISOString()).toBe('2026-12-01T03:00:00.000Z');
    });
});
