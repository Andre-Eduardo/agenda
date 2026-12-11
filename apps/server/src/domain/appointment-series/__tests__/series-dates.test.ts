import {InvalidInputException} from '@domain/@shared/exceptions';
import {MAX_SERIES_OCCURRENCES, planSeriesDates} from '@domain/appointment-series/series-dates';

describe('planSeriesDates', () => {
    // 2026-12-01 é uma terça-feira.
    const tuesdaysAndThursdays = {startDate: '2026-12-01', weekdays: [2, 4], count: 4, until: null};

    it('generates the dates on the chosen weekdays', () => {
        expect(planSeriesDates(tuesdaysAndThursdays)).toEqual([
            {date: '2026-12-01', skipped: false},
            {date: '2026-12-03', skipped: false},
            {date: '2026-12-08', skipped: false},
            {date: '2026-12-10', skipped: false},
        ]);
    });

    it('starts on the first matching weekday after the start date', () => {
        const dates = planSeriesDates({startDate: '2026-12-02', weekdays: [1], count: 2, until: null});

        expect(dates.map(({date}) => date)).toEqual(['2026-12-07', '2026-12-14']);
    });

    it('keeps the skipped dates in place without extending', () => {
        const dates = planSeriesDates(tuesdaysAndThursdays, (date) => date === '2026-12-03');

        expect(dates).toHaveLength(4);
        expect(dates.filter(({skipped}) => !skipped)).toHaveLength(3);
    });

    it('extends the series to keep the total when a date is skipped', () => {
        const dates = planSeriesDates(tuesdaysAndThursdays, (date) => date === '2026-12-03', true);

        expect(dates.map(({date}) => date)).toEqual([
            '2026-12-01',
            '2026-12-03',
            '2026-12-08',
            '2026-12-10',
            '2026-12-15',
        ]);
        expect(dates.filter(({skipped}) => !skipped)).toHaveLength(4);
    });

    it('stops at the until date', () => {
        const dates = planSeriesDates({startDate: '2026-12-01', weekdays: [2], count: null, until: '2026-12-22'});

        expect(dates.map(({date}) => date)).toEqual(['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']);
    });

    it('caps the number of sessions', () => {
        const dates = planSeriesDates({
            startDate: '2026-01-01',
            weekdays: [0, 1, 2, 3, 4, 5, 6],
            count: null,
            until: '2027-12-31',
        });

        expect(dates).toHaveLength(MAX_SERIES_OCCURRENCES);
    });

    it.each([
        [{weekdays: []}, 'appointment_series.invalid_weekdays'],
        [{weekdays: [7]}, 'appointment_series.invalid_weekdays'],
        [{count: null}, 'appointment_series.count_or_until'],
        [{until: '2026-12-31'}, 'appointment_series.count_or_until'],
        [{count: MAX_SERIES_OCCURRENCES + 1}, 'appointment_series.invalid_count'],
    ])('rejects an invalid rule %o', (override, message) => {
        expect(() => planSeriesDates({...tuesdaysAndThursdays, ...override})).toThrow(
            new InvalidInputException(message)
        );
    });

    it('rejects a rule whose dates are all skipped', () => {
        expect(() => planSeriesDates(tuesdaysAndThursdays, () => true)).toThrow('appointment_series.empty');
    });
});
