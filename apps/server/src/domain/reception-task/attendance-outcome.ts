import {PaymentMethod} from '@domain/appointment-payment/entities';
import {ReceptionTaskKind} from '@domain/reception-task/entities';

/** Desfecho escolhido pelo profissional ao finalizar o atendimento (F05). */
export enum AttendanceOutcomeType {
    /** Liberado: nada a fazer além de eventual cobrança. */
    RELEASE = 'RELEASE',
    RETURN = 'RETURN',
    REFERRAL = 'REFERRAL',
}

export type AttendanceOutcome = {
    type: AttendanceOutcomeType;
    /** Obrigatório quando RETURN. */
    returnInDays: number | null;
    /** Obrigatório quando REFERRAL. */
    referralTo: string | null;
    /** Recado opcional para a recepção. */
    message: string | null;
};

/** Situação financeira do atendimento no momento da finalização. */
export type OutcomeBilling = {
    pendingCents: number;
    paymentMethod: PaymentMethod | null;
};

export type ReceptionTaskDraft = {
    kind: ReceptionTaskKind;
    detail: string | null;
    note: string | null;
    dueDate: Date | null;
    amountCents: number | null;
};

/** Coberturas que não geram cobrança na recepção: o saldo é de pacote, assinatura ou convênio. */
const NOT_COLLECTED_AT_RECEPTION: ReadonlySet<PaymentMethod> = new Set([
    PaymentMethod.PACKAGE,
    PaymentMethod.SUBSCRIPTION,
    PaymentMethod.INSURANCE,
]);

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Tarefas que a recepção recebe quando o atendimento termina:
 * - RETURN → agendar retorno com prazo de hoje + N dias;
 * - REFERRAL → providenciar o encaminhamento;
 * - saldo pendente fora de pacote, assinatura e convênio → cobrar;
 * - recado sem nenhuma outra tarefa → recado. Com outra tarefa, o recado vai junto dela.
 */
export function receptionTasksForOutcome(
    outcome: AttendanceOutcome | null,
    billing: OutcomeBilling,
    now: Date
): ReceptionTaskDraft[] {
    const message = normalize(outcome?.message);
    const drafts: ReceptionTaskDraft[] = [];

    if (outcome?.type === AttendanceOutcomeType.RETURN && outcome.returnInDays !== null) {
        drafts.push(
            draft(ReceptionTaskKind.SCHEDULE_RETURN, {
                note: message,
                dueDate: startOfUtcDay(new Date(now.getTime() + outcome.returnInDays * DAY_MS)),
            })
        );
    }

    const referralTo = normalize(outcome?.referralTo);

    if (outcome?.type === AttendanceOutcomeType.REFERRAL && referralTo !== null) {
        drafts.push(draft(ReceptionTaskKind.REFERRAL, {detail: referralTo, note: message}));
    }

    const collectable = billing.paymentMethod === null || !NOT_COLLECTED_AT_RECEPTION.has(billing.paymentMethod);

    if (billing.pendingCents > 0 && collectable) {
        drafts.push(
            draft(ReceptionTaskKind.COLLECT_PAYMENT, {
                amountCents: billing.pendingCents,
                note: drafts.length === 0 ? message : null,
            })
        );
    }

    if (drafts.length === 0 && message !== null) drafts.push(draft(ReceptionTaskKind.MESSAGE, {note: message}));

    return drafts;
}

function draft(kind: ReceptionTaskKind, values: Partial<Omit<ReceptionTaskDraft, 'kind'>>): ReceptionTaskDraft {
    return {kind, detail: null, note: null, dueDate: null, amountCents: null, ...values};
}

function startOfUtcDay(date: Date): Date {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function normalize(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? '';

    return trimmed.length > 0 ? trimmed : null;
}
