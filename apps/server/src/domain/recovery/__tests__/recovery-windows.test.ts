import {recoveryWindows} from '@domain/recovery/recovery-windows';

describe('recoveryWindows', () => {
    it('uses the clinic local day for the day-based limits', () => {
        // 01:30 de 12/03 em Brasília = 04:30 UTC.
        const now = new Date('2030-03-12T04:30:00.000Z');
        const windows = recoveryWindows(now, 'America/Sao_Paulo');

        expect(windows.today).toBe('2030-03-12');
        expect(windows.startOfToday).toEqual(new Date('2030-03-12T03:00:00.000Z'));
        expect(windows.noShowSince).toEqual(new Date('2030-01-11T03:00:00.000Z'));
        // Hoje e os dois dias seguintes: até o início de 15/03.
        expect(windows.unconfirmedUntil).toEqual(new Date('2030-03-15T03:00:00.000Z'));
        expect(windows.recentActionSince).toEqual(new Date('2030-03-05T04:30:00.000Z'));
    });

    it('still reads the previous local day just before local midnight', () => {
        const windows = recoveryWindows(new Date('2030-03-13T02:59:00.000Z'), 'America/Sao_Paulo');

        expect(windows.today).toBe('2030-03-12');
    });
});
