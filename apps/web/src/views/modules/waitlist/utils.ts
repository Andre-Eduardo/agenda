import {DayPeriod} from '@agenda-app/client';

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0] as const;
export const PERIODS: DayPeriod[] = [DayPeriod.MORNING, DayPeriod.AFTERNOON, DayPeriod.EVENING];

/** Liga ou desliga um valor numa lista de escolhas. */
export function toggle<T>(list: readonly T[], value: T): T[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** Nome curto do dia da semana (0 = domingo) no idioma atual. */
export function weekdayLabel(weekday: number, locale: string): string {
    // 2023-01-01 foi um domingo.
    return new Intl.DateTimeFormat(locale, {weekday: 'short', timeZone: 'UTC'}).format(
        new Date(Date.UTC(2023, 0, 1 + weekday))
    );
}

/** Resumo das preferências de uma entrada, por exemplo "seg, qua · manhã". */
export function preferencesSummary(
    weekdays: readonly number[],
    periods: readonly DayPeriod[],
    locale: string,
    periodLabel: (period: DayPeriod) => string,
    anyLabel: string
): string {
    const days = WEEKDAYS.filter((day) => weekdays.includes(day)).map((day) => weekdayLabel(day, locale));
    const parts = PERIODS.filter((period) => periods.includes(period)).map(periodLabel);

    return [days.join(', ') || anyLabel, parts.join(', ') || anyLabel].join(' · ');
}
