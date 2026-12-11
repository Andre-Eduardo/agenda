export enum HolidaySource {
    /** Calculado em código (fixos e móveis). */
    NATIONAL = 'NATIONAL',
    /** Cadastrado pela clínica: estadual, municipal ou recesso. */
    CLINIC = 'CLINIC',
}

/** Feriado em uma data local (YYYY-MM-DD). */
export type HolidayOccurrence = {
    date: string;
    name: string;
    source: HolidaySource;
    /** Quando falso, o feriado só aparece na agenda e não gera aviso ao marcar. */
    blocksAgenda: boolean;
};

const FIXED_NATIONAL_HOLIDAYS: ReadonlyArray<[monthDay: string, name: string]> = [
    ['01-01', 'Confraternização Universal'],
    ['04-21', 'Tiradentes'],
    ['05-01', 'Dia do Trabalho'],
    ['09-07', 'Independência do Brasil'],
    ['10-12', 'Nossa Senhora Aparecida'],
    ['11-02', 'Finados'],
    ['11-15', 'Proclamação da República'],
    ['11-20', 'Dia Nacional de Zumbi e da Consciência Negra'],
    ['12-25', 'Natal'],
];

/** Dias em relação ao domingo de Páscoa. Carnaval e Corpus Christi são pontos facultativos, mas a maioria das clínicas fecha. */
const MOVABLE_NATIONAL_HOLIDAYS: ReadonlyArray<[offsetDays: number, name: string]> = [
    [-48, 'Carnaval'],
    [-47, 'Carnaval'],
    [-2, 'Sexta-feira Santa'],
    [60, 'Corpus Christi'],
];

function pad(value: number): string {
    return String(value).padStart(2, '0');
}

function formatUtcDate(date: Date): string {
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano), em UTC à meia-noite. */
export function easterSunday(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;

    return new Date(Date.UTC(year, month - 1, day));
}

/** Feriados nacionais (fixos e móveis) do ano, em ordem de data. */
export function nationalHolidays(year: number): HolidayOccurrence[] {
    const easter = easterSunday(year).getTime();
    const holidays: HolidayOccurrence[] = [
        ...FIXED_NATIONAL_HOLIDAYS.map(([monthDay, name]) => ({
            date: `${year}-${monthDay}`,
            name,
            source: HolidaySource.NATIONAL,
            blocksAgenda: true,
        })),
        ...MOVABLE_NATIONAL_HOLIDAYS.map(([offsetDays, name]) => ({
            date: formatUtcDate(new Date(easter + offsetDays * 86_400_000)),
            name,
            source: HolidaySource.NATIONAL,
            blocksAgenda: true,
        })),
    ];

    return holidays.toSorted((left, right) => left.date.localeCompare(right.date));
}

/** Feriados nacionais entre duas datas locais (inclusive). */
export function nationalHolidaysBetween(from: string, to: string): HolidayOccurrence[] {
    const firstYear = Number(from.slice(0, 4));
    const lastYear = Number(to.slice(0, 4));
    const holidays: HolidayOccurrence[] = [];

    for (let year = firstYear; year <= lastYear; year++) {
        holidays.push(...nationalHolidays(year).filter((holiday) => holiday.date >= from && holiday.date <= to));
    }

    return holidays;
}
