import type {TodayDashboard} from '@agenda-app/client';
import {describe, expect, it} from 'vitest';
import {addDays, orderActionCards} from './utils';

const full: TodayDashboard = {
    date: '2030-03-12',
    agenda: {total: 1, waiting: 0, inProgress: 0, completed: 0, missed: 0, upcoming: 1},
    money: {expectedBrl: 0, receivedBrl: 0, pendingBrl: 0, unconfirmedCount: 0, unconfirmedBrl: 0},
    pendingEvolutions: {total: 0, items: []},
    receptionTasks: {open: 0},
    activity: {arrivals: [], payments: []},
    recovery: {
        noShow: {count: 1, potentialBrl: 0},
        overdueReturn: {count: 0, potentialBrl: 0},
        unconfirmed: {count: 0, potentialBrl: 0},
    },
};

describe('orderActionCards', () => {
    it('puts money first for managers', () => {
        expect(orderActionCards(full, ['OWNER']).at(0)).toBe('money');
    });

    it('puts pending evolutions first for professionals', () => {
        expect(orderActionCards(full, ['PROFESSIONAL']).at(0)).toBe('evolutions');
    });

    it('puts the agenda and reception tasks first for the front desk, without the blocks it cannot see', () => {
        const reception = {...full, money: null, pendingEvolutions: null, recovery: null};

        expect(orderActionCards(reception, ['SECRETARY'])).toEqual(['agenda', 'receptionTasks', 'activity']);
    });
});

describe('addDays', () => {
    it('crosses month boundaries', () => {
        expect(addDays('2030-01-30', 7)).toBe('2030-02-06');
    });
});
