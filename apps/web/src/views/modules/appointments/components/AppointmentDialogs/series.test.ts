import type {AppointmentSeriesOccurrence} from '@agenda-app/client';
import {describe, expect, it} from 'vitest';
import {canCreateSeries, toggleSkipDate, toggleWeekday, weekdayOf} from './series';

const occurrence = (overrides: Partial<AppointmentSeriesOccurrence>): AppointmentSeriesOccurrence => ({
    index: 1,
    date: '2027-11-01',
    startAt: '2027-11-01T11:00:00.000Z',
    endAt: '2027-11-01T12:00:00.000Z',
    status: 'OK',
    skipped: false,
    holidayName: null,
    ...overrides,
});

describe('appointment series helpers', () => {
    it('reads the weekday of a local date', () => {
        expect(weekdayOf('2027-11-15')).toBe(1);
    });

    it('toggles weekdays in order and keeps at least one', () => {
        expect(toggleWeekday([4], 2)).toEqual([2, 4]);
        expect(toggleWeekday([2, 4], 2)).toEqual([4]);
        expect(toggleWeekday([4], 4)).toEqual([4]);
    });

    it('toggles a skipped date', () => {
        expect(toggleSkipDate([], '2027-11-22')).toEqual(['2027-11-22']);
        expect(toggleSkipDate(['2027-11-22'], '2027-11-22')).toEqual([]);
    });

    it('allows creating only when no kept session conflicts', () => {
        expect(canCreateSeries([occurrence({}), occurrence({status: 'HOLIDAY'})])).toBe(true);
        expect(canCreateSeries([occurrence({}), occurrence({status: 'CONFLICT'})])).toBe(false);
        expect(canCreateSeries([occurrence({status: 'CONFLICT', skipped: true}), occurrence({})])).toBe(true);
        expect(canCreateSeries([occurrence({skipped: true})])).toBe(false);
    });
});
