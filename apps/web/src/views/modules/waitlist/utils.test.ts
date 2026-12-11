import {describe, expect, it} from 'vitest';
import {preferencesSummary, toggle, weekdayLabel} from './utils';

describe('waitlist utils', () => {
    it('toggles a value in a list', () => {
        expect(toggle([1, 2], 2)).toEqual([1]);
        expect(toggle([1], 3)).toEqual([1, 3]);
    });

    it('labels weekdays with Sunday as 0', () => {
        expect(weekdayLabel(0, 'en-US')).toBe('Sun');
        expect(weekdayLabel(1, 'en-US')).toBe('Mon');
    });

    it('summarizes preferences in week order and falls back to "any"', () => {
        expect(preferencesSummary([3, 1], ['MORNING'], 'en-US', (period) => period.toLowerCase(), 'any')).toBe(
            'Mon, Wed · morning'
        );
        expect(preferencesSummary([], [], 'en-US', String, 'any')).toBe('any · any');
    });
});
