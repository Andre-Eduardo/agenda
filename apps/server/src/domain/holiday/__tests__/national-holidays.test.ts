import {
    HolidaySource,
    easterSunday,
    nationalHolidays,
    nationalHolidaysBetween,
} from '@domain/holiday/national-holidays';

describe('national holidays', () => {
    it.each([
        [2025, '2025-04-20'],
        [2026, '2026-04-05'],
        [2027, '2027-03-28'],
        [2028, '2028-04-16'],
        [2029, '2029-04-01'],
        [2030, '2030-04-21'],
    ])('computes Easter Sunday of %i', (year, expected) => {
        expect(easterSunday(year).toISOString().slice(0, 10)).toBe(expected);
    });

    it.each([
        [2025, ['2025-03-03', '2025-03-04'], '2025-04-18', '2025-06-19'],
        [2026, ['2026-02-16', '2026-02-17'], '2026-04-03', '2026-06-04'],
        [2027, ['2027-02-08', '2027-02-09'], '2027-03-26', '2027-05-27'],
        [2028, ['2028-02-28', '2028-02-29'], '2028-04-14', '2028-06-15'],
        [2029, ['2029-02-12', '2029-02-13'], '2029-03-30', '2029-05-31'],
        [2030, ['2030-03-04', '2030-03-05'], '2030-04-19', '2030-06-20'],
    ])('places the movable holidays of %i', (year, carnival, goodFriday, corpusChristi) => {
        const byName = (name: string) =>
            nationalHolidays(year)
                .filter((holiday) => holiday.name === name)
                .map((holiday) => holiday.date);

        expect(byName('Carnaval')).toEqual(carnival);
        expect(byName('Sexta-feira Santa')).toEqual([goodFriday]);
        expect(byName('Corpus Christi')).toEqual([corpusChristi]);
    });

    it('lists the fixed holidays in date order, all blocking the agenda', () => {
        const holidays = nationalHolidays(2026);

        expect(holidays).toHaveLength(13);
        expect(holidays.map((holiday) => holiday.date)).toEqual(
            holidays.map((holiday) => holiday.date).toSorted((left, right) => left.localeCompare(right))
        );
        expect(holidays.find((holiday) => holiday.date === '2026-11-20')?.name).toContain('Consciência Negra');
        expect(holidays.every((holiday) => holiday.blocksAgenda && holiday.source === HolidaySource.NATIONAL)).toBe(
            true
        );
    });

    it('filters a range that crosses the year', () => {
        expect(nationalHolidaysBetween('2026-12-20', '2027-01-05').map((holiday) => holiday.date)).toEqual([
            '2026-12-25',
            '2027-01-01',
        ]);
    });
});
