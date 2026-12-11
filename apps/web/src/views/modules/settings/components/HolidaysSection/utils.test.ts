import {describe, expect, it} from 'vitest';
import {addDaysKey, formatDateKey, todayKey} from './utils';

describe('holiday date helpers', () => {
    it('formats today as a local date key', () => {
        expect(todayKey(new Date(2026, 11, 5, 23, 30))).toBe('2026-12-05');
    });

    it('adds days across months and years', () => {
        expect(addDaysKey('2026-12-30', 3)).toBe('2027-01-02');
    });

    it('formats a date key without shifting the day', () => {
        expect(formatDateKey('2027-04-21', 'pt-BR')).toContain('21/04/2027');
    });
});
