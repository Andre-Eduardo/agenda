import type {QueryClient} from '@tanstack/react-query';
import type {TFunction} from 'i18next';
import {toast} from 'sonner';
import {getApiErrorDetail} from '@/views/modules/appointments/shared/appointment-helpers';

/** Formas de pagamento que movimentam uma conta do livro-caixa. */
export const LEDGER_METHODS = ['CASH', 'PIX', 'CREDIT_CARD', 'DEBIT_CARD', 'BANK_TRANSFER'] as const;

export type LedgerMethod = (typeof LEDGER_METHODS)[number];

export function isLedgerMethod(value: string): value is LedgerMethod {
    return LEDGER_METHODS.some((method) => method === value);
}

/** Data local no formato do input `type="date"` (YYYY-MM-DD). */
export function toDateInput(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${date.getFullYear()}-${month}-${day}`;
}

/** Mês local no formato do input `type="month"` (YYYY-MM). */
export function toMonthInput(date: Date): string {
    return toDateInput(date).slice(0, 7);
}

/** Mês anterior ao atual, o primeiro que já pode ter o repasse fechado. */
export function previousMonth(): string {
    const today = new Date();

    return toMonthInput(new Date(today.getFullYear(), today.getMonth() - 1, 1));
}

export function startOfDay(value: string): string {
    return new Date(`${value}T00:00:00`).toISOString();
}

export function endOfDay(value: string): string {
    return new Date(`${value}T23:59:59.999`).toISOString();
}

/** Converte o texto digitado ("1.234,56" ou "1234.56") em número; NaN quando inválido. */
export function parseAmount(value: string): number {
    const trimmed = value.trim();

    if (trimmed === '') return Number.NaN;

    const normalized = trimmed.includes(',') ? trimmed.replaceAll('.', '').replace(',', '.') : trimmed;

    return Number(normalized);
}

export function formatDate(value: string | null): string {
    if (value === null) return '—';

    return new Date(value).toLocaleDateString();
}

/** Mostra o erro da API traduzido, com uma mensagem padrão quando não houver detalhe. */
export function apiErrorToast(t: TFunction) {
    return (error: unknown) => toast.error(getApiErrorDetail(error) ?? t('finance.saveError'));
}

/** Recarrega as consultas cujo primeiro segmento da chave começa com um dos caminhos. */
export function invalidatePaths(queryClient: QueryClient, paths: string[]): void {
    void queryClient.invalidateQueries({
        predicate: (query) => {
            const [first] = query.queryKey;

            return typeof first === 'string' && paths.some((path) => first.startsWith(path));
        },
    });
}

/** Caminhos de API afetados por qualquer movimento de dinheiro. */
export const MONEY_PATHS = [
    '/api/v1/financial-entries',
    '/api/v1/financial-accounts',
    '/api/v1/cash-flow',
    '/api/v1/cashiers',
    '/api/v1/card-receivables',
    '/api/v1/payouts',
];
