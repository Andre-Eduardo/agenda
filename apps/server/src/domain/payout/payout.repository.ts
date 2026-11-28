import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PayoutRule, PayoutRuleId, ProfessionalPayout, ProfessionalPayoutId} from '@domain/payout/entities';

/**
 * O que o profissional gerou no mês, por atendimento: dinheiro recebido (líquido de
 * estornos) no período, ou a sessão de pacote/assinatura feita no período, a valor
 * proporcional.
 */
export type PayoutSource = {
    appointmentId: string;
    occurredAt: Date;
    description: string;
    procedureId: string | null;
    insurancePlanId: string | null;
    /** Valor cheio do atendimento (base para a proporção do valor fixo). */
    fullCents: number;
    /** Recebido no período, menos estornos; numa sessão de pacote, o valor proporcional. */
    receivedCents: number;
    /** Taxas de cartão dos recebimentos do período. */
    feeCents: number;
};

export type PayoutListFilter = {
    clinicId: ClinicId;
    memberId?: ClinicMemberId;
    period?: string;
};

export interface PayoutRepository {
    findRuleById(id: PayoutRuleId): Promise<PayoutRule | null>;
    listRules(clinicId: ClinicId, memberId?: ClinicMemberId): Promise<PayoutRule[]>;
    saveRule(rule: PayoutRule): Promise<void>;
    deleteRule(id: PayoutRuleId): Promise<void>;
    findById(id: ProfessionalPayoutId): Promise<ProfessionalPayout | null>;
    findClosed(clinicId: ClinicId, memberId: ClinicMemberId, period: string): Promise<ProfessionalPayout | null>;
    list(filter: PayoutListFilter): Promise<ProfessionalPayout[]>;
    save(payout: ProfessionalPayout): Promise<void>;
    sources(clinicId: ClinicId, memberId: ClinicMemberId, from: Date, to: Date): Promise<PayoutSource[]>;
}

export abstract class PayoutRepository {}
