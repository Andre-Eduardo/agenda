/** Data local de hoje (YYYY-MM-DD) no fuso do navegador. */
export function todayKey(now: Date = new Date()): string {
    const pad = (value: number) => String(value).padStart(2, '0');

    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Soma dias a uma data local (YYYY-MM-DD). */
export function addDaysKey(date: string, days: number): string {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Formata uma data local (YYYY-MM-DD) sem passar pelo fuso: 2027-04-21 → "qua., 21/04/2027". */
export function formatDateKey(date: string, locale: string): string {
    return new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
}
