import {createContext, useContext, useMemo} from 'react';
import {useListHolidays} from '@agenda-app/client';
import {css} from '@/styled-system/css';

/** Feriados do período visível da agenda, por data local (F18). */
export const HolidaysContext = createContext<ReadonlyMap<string, string>>(new Map());

const holidayTag = css({
    display: 'block',
    fontSize: 'xs',
    fontWeight: 'medium',
    color: 'amber.700',
    bg: 'amber.50',
    borderRadius: 'sm',
    px: '1',
    mt: '0.5',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
});

/** Carrega os feriados (nacionais e da clínica) entre duas datas locais YYYY-MM-DD. */
export function useHolidayMap(from: string, to: string): ReadonlyMap<string, string> {
    const holidays = useListHolidays({from, to});

    return useMemo(() => {
        const byDate = new Map<string, string>();

        for (const holiday of holidays.data ?? []) {
            const current = byDate.get(holiday.date);

            byDate.set(holiday.date, current ? `${current} · ${holiday.name}` : holiday.name);
        }

        return byDate;
    }, [holidays.data]);
}

/** Faixa com o nome do feriado no cabeçalho do dia; não renderiza nada em dia comum. */
export function HolidayTag({date}: {date: string}) {
    const name = useContext(HolidaysContext).get(date);

    if (!name) return null;

    return (
        <span className={holidayTag} title={name} data-testid="holiday-tag">
            {name}
        </span>
    );
}
