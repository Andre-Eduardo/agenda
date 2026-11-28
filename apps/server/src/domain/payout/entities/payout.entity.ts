import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException, PreconditionException} from '@domain/@shared/exceptions';
import {toZonedParts} from '@domain/@shared/utils/time-zone';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialEntryId} from '@domain/financial-entry/entities';

export enum PayoutRuleKind {
    PERCENT = 'PERCENT',
    FIXED = 'FIXED',
}

export enum PayoutBasis {
    /** Sobre o valor recebido. */
    GROSS = 'GROSS',
    /** Sobre o valor recebido menos a taxa do cartão. */
    NET = 'NET',
}

export enum ProfessionalPayoutStatus {
    CLOSED = 'CLOSED',
    CANCELED = 'CANCELED',
}

export const PayoutExceptions = {
    rule_not_found: 'payout.rule_not_found',
    rule_exists: 'payout.rule_exists',
    invalid_rule: 'payout.invalid_rule',
    not_found: 'payout.not_found',
    already_closed: 'payout.already_closed',
    invalid_period: 'payout.invalid_period',
    period_not_over: 'payout.period_not_over',
    cannot_cancel: 'payout.cannot_cancel',
    not_professional: 'payout.not_professional',
} as const;

export type PayoutRuleScope = {
    procedureId: string | null;
    insurancePlanId: string | null;
};

/**
 * Regra de repasse de um profissional. Sem procedimento e sem convênio é a regra padrão;
 * com um deles (ou os dois) vale só para aquele procedimento ou convênio.
 */
export class PayoutRule extends AggregateRoot<PayoutRuleId> {
    clinicId: ClinicId;
    memberId: ClinicMemberId;
    procedureId: string | null;
    insurancePlanId: string | null;
    kind: PayoutRuleKind;
    /** Centésimos de ponto: 40% = 4000. */
    percentBps: number | null;
    fixedCents: number | null;
    basis: PayoutBasis;

    constructor(props: AllEntityProps<PayoutRule>) {
        super(props);
        this.clinicId = props.clinicId;
        this.memberId = props.memberId;
        this.procedureId = props.procedureId;
        this.insurancePlanId = props.insurancePlanId;
        this.kind = props.kind;
        this.percentBps = props.percentBps;
        this.fixedCents = props.fixedCents;
        this.basis = props.basis;
        assertRule(this);
    }

    static create(props: Omit<AllEntityProps<PayoutRule>, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>): PayoutRule {
        const now = new Date();

        return new PayoutRule({...props, id: PayoutRuleId.generate(), createdAt: now, updatedAt: now, deletedAt: null});
    }

    change(props: Pick<PayoutRule, 'kind' | 'percentBps' | 'fixedCents' | 'basis'>): void {
        this.kind = props.kind;
        this.percentBps = props.percentBps;
        this.fixedCents = props.fixedCents;
        this.basis = props.basis;
        assertRule(this);
        this.update();
    }

    /** Quão específica é para o atendimento; null quando não se aplica. */
    specificity(scope: PayoutRuleScope): number | null {
        if (this.procedureId !== null && this.procedureId !== scope.procedureId) return null;

        if (this.insurancePlanId !== null && this.insurancePlanId !== scope.insurancePlanId) return null;

        return (this.procedureId === null ? 0 : 2) + (this.insurancePlanId === null ? 0 : 1);
    }

    /**
     * Valor do repasse: percentual sobre a base, ou valor fixo por atendimento na proporção do
     * que foi recebido no mês (um estorno devolve a mesma proporção).
     */
    amountFor(baseCents: number, share: number): number {
        if (this.kind === PayoutRuleKind.PERCENT) {
            return Math.round((baseCents * (this.percentBps ?? 0)) / 10_000);
        }

        return Math.round((this.fixedCents ?? 0) * share);
    }

    summary(): string {
        const basis = this.basis === PayoutBasis.NET ? ' do líquido' : '';

        return this.kind === PayoutRuleKind.PERCENT
            ? `${((this.percentBps ?? 0) / 100).toFixed(2).replace('.', ',')}%${basis}`
            : `R$ ${((this.fixedCents ?? 0) / 100).toFixed(2).replace('.', ',')} por atendimento`;
    }

    toJSON(): EntityJson<PayoutRule> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            memberId: this.memberId.toJSON(),
            procedureId: this.procedureId,
            insurancePlanId: this.insurancePlanId,
            kind: this.kind,
            percentBps: this.percentBps,
            fixedCents: this.fixedCents,
            basis: this.basis,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

function assertRule(rule: PayoutRule): void {
    const valid =
        rule.kind === PayoutRuleKind.PERCENT
            ? Number.isInteger(rule.percentBps) &&
              (rule.percentBps ?? -1) >= 0 &&
              (rule.percentBps ?? 0) <= 10_000 &&
              rule.fixedCents === null
            : Number.isSafeInteger(rule.fixedCents) && (rule.fixedCents ?? -1) >= 0 && rule.percentBps === null;

    if (!valid) {
        throw new InvalidInputException(PayoutExceptions.invalid_rule);
    }
}

export type PayoutItem = {
    appointmentId: string;
    description: string;
    occurredAt: Date;
    baseCents: number;
    amountCents: number;
    ruleSummary: string;
};

/** Fechamento mensal do repasse de um profissional. */
export class ProfessionalPayout extends AggregateRoot<ProfessionalPayoutId> {
    clinicId: ClinicId;
    memberId: ClinicMemberId;
    /** YYYY-MM. */
    period: string;
    status: ProfessionalPayoutStatus;
    totalCents: number;
    entryId: FinancialEntryId | null;
    closedByMemberId: ClinicMemberId;
    closedAt: Date;
    canceledAt: Date | null;
    items: PayoutItem[];

    constructor(props: AllEntityProps<ProfessionalPayout>) {
        super(props);
        this.clinicId = props.clinicId;
        this.memberId = props.memberId;
        this.period = props.period;
        this.status = props.status;
        this.totalCents = props.totalCents;
        this.entryId = props.entryId;
        this.closedByMemberId = props.closedByMemberId;
        this.closedAt = props.closedAt;
        this.canceledAt = props.canceledAt;
        this.items = props.items.map((item) => ({...item}));
    }

    static close(props: {
        clinicId: ClinicId;
        memberId: ClinicMemberId;
        period: string;
        items: PayoutItem[];
        closedByMemberId: ClinicMemberId;
    }): ProfessionalPayout {
        const now = new Date();

        return new ProfessionalPayout({
            id: ProfessionalPayoutId.generate(),
            clinicId: props.clinicId,
            memberId: props.memberId,
            period: props.period,
            status: ProfessionalPayoutStatus.CLOSED,
            // Estornos de meses anteriores podem deixar o mês negativo; não se cobra o profissional.
            totalCents: Math.max(
                props.items.reduce((sum, item) => sum + item.amountCents, 0),
                0
            ),
            entryId: null,
            closedByMemberId: props.closedByMemberId,
            closedAt: now,
            canceledAt: null,
            items: props.items,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    attachEntry(entryId: FinancialEntryId): void {
        this.entryId = entryId;
        this.update();
    }

    cancel(now = new Date()): void {
        if (this.status !== ProfessionalPayoutStatus.CLOSED) {
            throw new PreconditionException(PayoutExceptions.cannot_cancel);
        }

        this.status = ProfessionalPayoutStatus.CANCELED;
        this.canceledAt = now;
        this.update();
    }

    toJSON(): EntityJson<ProfessionalPayout> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            memberId: this.memberId.toJSON(),
            period: this.period,
            status: this.status,
            totalCents: this.totalCents,
            entryId: this.entryId?.toJSON() ?? null,
            closedByMemberId: this.closedByMemberId.toJSON(),
            closedAt: this.closedAt.toJSON(),
            canceledAt: this.canceledAt?.toJSON() ?? null,
            items: this.items.map((item) => ({...item, occurredAt: item.occurredAt.toJSON()})),
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: null,
        };
    }
}

/** Início e fim (exclusivo) do mês no fuso da clínica. */
export function periodRange(period: string): {from: Date; to: Date} {
    const match = /^(\d{4})-(\d{2})$/.exec(period);
    const month = match ? Number(match[2]) : 0;

    if (match === null || month < 1 || month > 12) {
        throw new InvalidInputException(PayoutExceptions.invalid_period);
    }

    const year = Number(match[1]);
    const next = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;

    return {from: localMidnight(`${period}-01`), to: localMidnight(`${next}-01`)};
}

function localMidnight(day: string): Date {
    const [year, month, date] = day.split('-').map(Number);

    // Procura o deslocamento do fuso (-14h a +14h) em que a hora local é 00:00 do dia.
    for (let offset = -14; offset <= 14; offset++) {
        const candidate = new Date(Date.UTC(year, month - 1, date, offset));
        const parts = toZonedParts(candidate);

        if (parts.date === day && parts.time === '00:00') return candidate;
    }

    return new Date(Date.UTC(year, month - 1, date));
}

export class PayoutRuleId extends EntityId<'PayoutRuleId'> {
    static from(value: string): PayoutRuleId {
        return new PayoutRuleId(value);
    }

    static generate(): PayoutRuleId {
        return new PayoutRuleId();
    }
}

export class ProfessionalPayoutId extends EntityId<'ProfessionalPayoutId'> {
    static from(value: string): ProfessionalPayoutId {
        return new ProfessionalPayoutId(value);
    }

    static generate(): ProfessionalPayoutId {
        return new ProfessionalPayoutId();
    }
}
