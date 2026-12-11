import {AxiosError, type ApiProblem, RecoveryQueue} from '@agenda-app/client';
import {translateApiError} from '@/utils/translate-api-error';

export const QUEUES: RecoveryQueue[] = [RecoveryQueue.NO_SHOW, RecoveryQueue.OVERDUE_RETURN, RecoveryQueue.UNCONFIRMED];

export function isRecoveryQueue(value: unknown): value is RecoveryQueue {
    return typeof value === 'string' && QUEUES.some((queue) => queue === value);
}

/** Chave do contador de cada fila no resumo (`GET /recovery/summary`). */
export const SUMMARY_KEY = {
    NO_SHOW: 'noShow',
    OVERDUE_RETURN: 'overdueReturn',
    UNCONFIRMED: 'unconfirmed',
} as const satisfies Record<RecoveryQueue, string>;

export function apiErrorMessage(error: unknown, fallback: string): string {
    const detail = error instanceof AxiosError ? (error.response?.data as ApiProblem | undefined)?.detail : undefined;

    return translateApiError(detail, fallback);
}
