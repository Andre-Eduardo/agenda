import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {ProcedureId} from '@domain/procedure/procedure.entity';
import {DayPeriod, WaitlistEntry, type WaitlistPreferences, type WaitlistSlot} from '@domain/waitlist/entities';
import {matchesSlot, periodOf} from '@domain/waitlist/waitlist-matching';

describe('waitlist matching', () => {
    const professional = ClinicMemberId.generate();
    const procedure = ProcedureId.generate();
    // Quinta, 14/03/2030, 14:30 em Brasília.
    const slot: WaitlistSlot = {
        memberId: professional,
        startAt: new Date('2030-03-14T17:30:00.000Z'),
        endAt: new Date('2030-03-14T18:00:00.000Z'),
        procedureId: procedure,
        sourceAppointmentId: AppointmentId.generate(),
    };
    const any: WaitlistPreferences = {
        professionalMemberId: null,
        procedureId: null,
        weekdays: [],
        periods: [],
        earliestDate: null,
        note: null,
    };

    function entry(preferences: Partial<WaitlistPreferences>): WaitlistEntry {
        return WaitlistEntry.create({
            ...any,
            ...preferences,
            clinicId: ClinicId.generate(),
            patientId: PatientId.generate(),
            createdByMemberId: ClinicMemberId.generate(),
        });
    }

    it('splits the day in morning, afternoon and evening', () => {
        expect(periodOf('11:59')).toBe(DayPeriod.MORNING);
        expect(periodOf('12:00')).toBe(DayPeriod.AFTERNOON);
        expect(periodOf('18:00')).toBe(DayPeriod.EVENING);
    });

    it('accepts any slot without preferences', () => {
        expect(matchesSlot(entry({}), slot)).toBe(true);
    });

    it('checks professional and procedure', () => {
        expect(matchesSlot(entry({professionalMemberId: professional}), slot)).toBe(true);
        expect(matchesSlot(entry({professionalMemberId: ClinicMemberId.generate()}), slot)).toBe(false);
        expect(matchesSlot(entry({procedureId: procedure}), slot)).toBe(true);
        expect(matchesSlot(entry({procedureId: ProcedureId.generate()}), slot)).toBe(false);
        expect(matchesSlot(entry({procedureId: procedure}), {...slot, procedureId: null})).toBe(false);
    });

    it('uses the local weekday and period of the slot', () => {
        expect(matchesSlot(entry({weekdays: [4]}), slot)).toBe(true);
        expect(matchesSlot(entry({weekdays: [1, 2]}), slot)).toBe(false);
        expect(matchesSlot(entry({periods: [DayPeriod.AFTERNOON]}), slot)).toBe(true);
        expect(matchesSlot(entry({periods: [DayPeriod.MORNING, DayPeriod.EVENING]}), slot)).toBe(false);
    });

    it('does not offer before the earliest date', () => {
        expect(matchesSlot(entry({earliestDate: '2030-03-14'}), slot)).toBe(true);
        expect(matchesSlot(entry({earliestDate: '2030-03-15'}), slot)).toBe(false);
    });

    it('ignores entries that are no longer waiting', () => {
        const booked = entry({});

        booked.book();
        expect(matchesSlot(booked, slot)).toBe(false);
    });
});
