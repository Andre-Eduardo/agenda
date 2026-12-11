import type {AppointmentSeriesOccurrence, SeriesOccurrenceStatus} from '@agenda-app/client';

/** Estados que impedem criar a série enquanto a data não for pulada. */
export const BLOCKING_STATUSES: readonly SeriesOccurrenceStatus[] = ['CONFLICT', 'PAST'];

/** Dia da semana (0 = domingo) de uma data local YYYY-MM-DD. */
export function weekdayOf(date: string): number {
    return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Liga ou desliga um dia da semana, mantendo a ordem e pelo menos um dia. */
export function toggleWeekday(weekdays: readonly number[], day: number): number[] {
    if (weekdays.includes(day)) {
        return weekdays.length === 1 ? [...weekdays] : weekdays.filter((value) => value !== day);
    }

    return [...weekdays, day].toSorted((left, right) => left - right);
}

/** Liga ou desliga uma data na lista de datas puladas pelo usuário. */
export function toggleSkipDate(skipDates: readonly string[], date: string): string[] {
    return skipDates.includes(date) ? skipDates.filter((value) => value !== date) : [...skipDates, date];
}

/** A série pode ser criada quando sobra sessão e nenhuma sessão mantida tem conflito ou já passou. */
export function canCreateSeries(occurrences: readonly AppointmentSeriesOccurrence[]): boolean {
    const kept = occurrences.filter((occurrence) => !occurrence.skipped);

    return kept.length > 0 && !kept.some((occurrence) => BLOCKING_STATUSES.includes(occurrence.status));
}
