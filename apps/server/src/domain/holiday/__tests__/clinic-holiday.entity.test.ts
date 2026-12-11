import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {ClinicHoliday} from '@domain/holiday/entities';

describe('ClinicHoliday', () => {
    const base = {
        clinicId: ClinicId.generate(),
        date: '2026-01-20',
        name: '  São Sebastião  ',
        blocksAgenda: true,
        createdByMemberId: ClinicMemberId.generate(),
    };

    it('creates a holiday with a trimmed name', () => {
        const holiday = ClinicHoliday.create(base);

        expect(holiday.name).toBe('São Sebastião');
        expect(holiday.toJSON()).toMatchObject({date: '2026-01-20', blocksAgenda: true});
    });

    it.each(['2026-1-20', '20/01/2026', '2026-13-01'])('rejects the date %s', (date) => {
        expect(() => ClinicHoliday.create({...base, date})).toThrow('clinic_holiday.invalid_date');
    });

    it('requires a name', () => {
        expect(() => ClinicHoliday.create({...base, name: '   '})).toThrow('clinic_holiday.name_required');
    });
});
