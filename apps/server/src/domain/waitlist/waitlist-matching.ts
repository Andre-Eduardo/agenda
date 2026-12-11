import {DEFAULT_CLINIC_TIME_ZONE, toZonedParts} from '@domain/@shared/utils';
import {DayPeriod, type WaitlistEntry, type WaitlistSlot} from '@domain/waitlist/entities';

/** Máximo de ofertas por paciente no mesmo dia (como no SensPsi). */
export const MAX_OFFERS_PER_DAY = 3;
/** Só se oferece um horário que ainda está a pelo menos tantas horas de distância. */
export const MIN_LEAD_HOURS = 2;

export function periodOf(time: string): DayPeriod {
    const [hour] = time.split(':').map(Number);

    if (hour < 12) return DayPeriod.MORNING;

    if (hour < 18) return DayPeriod.AFTERNOON;

    return DayPeriod.EVENING;
}

/** A entrada aceita este horário? Profissional, procedimento, dia da semana, período e data mínima. */
export function matchesSlot(
    entry: WaitlistEntry,
    slot: WaitlistSlot,
    timeZone: string = DEFAULT_CLINIC_TIME_ZONE
): boolean {
    if (!entry.isWaiting()) return false;

    if (entry.professionalMemberId !== null && !entry.professionalMemberId.equals(slot.memberId)) return false;

    if (entry.procedureId !== null && (slot.procedureId === null || !entry.procedureId.equals(slot.procedureId))) {
        return false;
    }

    const {date, dayOfWeek, time} = toZonedParts(slot.startAt, timeZone);

    if (entry.weekdays.length > 0 && !entry.weekdays.includes(dayOfWeek)) return false;

    if (entry.periods.length > 0 && !entry.periods.includes(periodOf(time))) return false;

    return entry.earliestDate === null || entry.earliestDate <= date;
}
