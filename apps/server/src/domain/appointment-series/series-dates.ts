import {InvalidInputException} from '@domain/@shared/exceptions';

/** Limite de sessões marcadas por série e de dias olhados à frente ao gerar as datas. */
export const MAX_SERIES_OCCURRENCES = 60;
const MAX_LOOKAHEAD_DAYS = 2 * 366;
const DAY_MS = 86_400_000;

export type SeriesDateRule = {
    /** Primeiro dia possível (YYYY-MM-DD, data local). */
    startDate: string;
    /** Dias da semana, 0 (domingo) a 6 (sábado). */
    weekdays: readonly number[];
    /** Total de sessões. Exatamente um entre `count` e `until`. */
    count: number | null;
    /** Último dia possível (YYYY-MM-DD, inclusive). */
    until: string | null;
};

export type PlannedSeriesDate = {
    date: string;
    /** Data pulada (feriado ou escolha do usuário): não vira consulta. */
    skipped: boolean;
};

function toUtcDay(date: string): number {
    const [year, month, day] = date.split('-').map(Number);

    return Date.UTC(year, month - 1, day);
}

function formatUtcDay(time: number): string {
    return new Date(time).toISOString().slice(0, 10);
}

function assertRule(rule: SeriesDateRule): void {
    const weekdays = new Set(rule.weekdays);

    if (weekdays.size === 0 || [...weekdays].some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
        throw new InvalidInputException('appointment_series.invalid_weekdays', [
            {field: 'weekdays', reason: 'Use one or more days from 0 (Sunday) to 6 (Saturday).'},
        ]);
    }

    if ((rule.count === null) === (rule.until === null)) {
        throw new InvalidInputException('appointment_series.count_or_until', [
            {field: 'count', reason: 'Inform either count or until.'},
        ]);
    }

    if (
        rule.count !== null &&
        (!Number.isInteger(rule.count) || rule.count < 1 || rule.count > MAX_SERIES_OCCURRENCES)
    ) {
        throw new InvalidInputException('appointment_series.invalid_count', [
            {field: 'count', reason: `Between 1 and ${MAX_SERIES_OCCURRENCES}.`},
        ]);
    }

    if (rule.until !== null && rule.until < rule.startDate) {
        throw new InvalidInputException('appointment_series.invalid_until', [
            {field: 'until', reason: 'until must not be before the start date.'},
        ]);
    }
}

/**
 * Gera as datas da série a partir da regra. `isSkipped` marca as datas que não viram consulta
 * (feriado, escolha do usuário). Com `extendOnSkip`, cada data pulada é compensada por mais uma no
 * fim, para manter o total de sessões (só faz sentido com `count`).
 */
export function planSeriesDates(
    rule: SeriesDateRule,
    isSkipped: (date: string) => boolean = () => false,
    extendOnSkip = false
): PlannedSeriesDate[] {
    assertRule(rule);

    const weekdays = new Set(rule.weekdays);
    const first = toUtcDay(rule.startDate);
    const last = rule.until === null ? Number.POSITIVE_INFINITY : toUtcDay(rule.until);
    const planned: PlannedSeriesDate[] = [];
    let kept = 0;

    for (let offset = 0; offset <= MAX_LOOKAHEAD_DAYS; offset++) {
        const time = first + offset * DAY_MS;

        if (time > last) break;

        if (!weekdays.has(new Date(time).getUTCDay())) continue;

        const date = formatUtcDay(time);
        const skipped = isSkipped(date);

        planned.push({date, skipped});

        if (!skipped) kept++;

        if (kept >= MAX_SERIES_OCCURRENCES) break;

        if (rule.count !== null && (extendOnSkip ? kept : planned.length) >= rule.count) break;
    }

    if (kept === 0) {
        throw new InvalidInputException('appointment_series.empty', [
            {field: 'weekdays', reason: 'The rule does not produce any session.'},
        ]);
    }

    return planned;
}
