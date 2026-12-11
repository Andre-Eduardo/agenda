import {DEFAULT_CLINIC_TIME_ZONE, fromZonedParts, toZonedParts} from '@domain/@shared/utils';

/** Faltas mais antigas que isso saem da fila de faltas. */
export const NO_SHOW_LOOKBACK_DAYS = 60;
/** Consultas não confirmadas entram na fila quando faltam até tantos dias. */
export const UNCONFIRMED_AHEAD_DAYS = 2;
/** Um contato registrado tira o paciente das filas por tantos dias (como no Pulse). */
export const RECENT_ACTION_DAYS = 7;

const DAY_MS = 86_400_000;

/**
 * Limites de tempo das filas, calculados a partir de `now`. As datas são instantes UTC; os limites
 * em dias seguem o dia local da clínica.
 */
export type RecoveryWindows = {
    now: Date;
    timeZone: string;
    /** Hoje na clínica, `YYYY-MM-DD`. */
    today: string;
    /** Início do dia de hoje na clínica: um retorno vence quando a data prevista é anterior a ele. */
    startOfToday: Date;
    /** Faltas a partir daqui. */
    noShowSince: Date;
    /** Consultas não confirmadas até aqui (exclusivo). */
    unconfirmedUntil: Date;
    /** Contatos registrados a partir daqui escondem o paciente. */
    recentActionSince: Date;
};

function shiftDate(date: string, days: number): string {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function recoveryWindows(now: Date, timeZone: string = DEFAULT_CLINIC_TIME_ZONE): RecoveryWindows {
    const {date} = toZonedParts(now, timeZone);

    return {
        now,
        timeZone,
        today: date,
        startOfToday: fromZonedParts(date, '00:00', timeZone),
        noShowSince: fromZonedParts(shiftDate(date, -NO_SHOW_LOOKBACK_DAYS), '00:00', timeZone),
        unconfirmedUntil: fromZonedParts(shiftDate(date, UNCONFIRMED_AHEAD_DAYS + 1), '00:00', timeZone),
        recentActionSince: new Date(now.getTime() - RECENT_ACTION_DAYS * DAY_MS),
    };
}
