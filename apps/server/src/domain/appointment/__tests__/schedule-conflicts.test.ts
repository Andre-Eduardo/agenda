import {exceedsRoomCapacity, findMemberConflict} from '@domain/appointment/schedule-conflicts';
import {PatientId} from '@domain/patient/entities';

const startAt = new Date('2030-01-01T09:00:00.000Z');
const endAt = new Date('2030-01-01T10:00:00.000Z');
const midpoint = new Date('2030-01-01T09:30:00.000Z');
const patientId = PatientId.generate();
const procedure = {id: 'pilates'};
const booking = {startAt, endAt, procedure, patientIds: [patientId]};

function existingBooking() {
    return {startAt, endAt, procedure, patientId: PatientId.generate()};
}

describe('member schedule conflicts', () => {
    it('fits the fifth patient and refuses the sixth', () => {
        const overlaps = Array.from({length: 5}, existingBooking);

        expect(findMemberConflict(booking, overlaps.slice(0, 4), 5)).toBeNull();
        expect(findMemberConflict(booking, overlaps, 5)).toBe('appointment.group_full');
    });

    it('keeps a capacity of one exclusive', () => {
        expect(findMemberConflict(booking, [], 1)).toBeNull();
        expect(findMemberConflict(booking, [existingBooking()], 1)).toBe('appointment.member_conflict');
    });

    it.each([
        ['a different start', {startAt: midpoint}],
        ['a different end', {endAt: midpoint}],
        ['a different procedure', {procedure: {id: 'hydrotherapy'}}],
        ['no procedure', {procedure: null}],
    ])('refuses a group with %s even when the other appointments match', (_, change) => {
        expect(findMemberConflict(booking, [existingBooking(), {...existingBooking(), ...change}], 5)).toBe(
            'appointment.member_conflict'
        );
    });

    it('refuses the same patient in the same group even if there is still capacity', () => {
        expect(findMemberConflict(booking, [{...existingBooking(), patientId}], 5)).toBe(
            'appointment.patient_conflict'
        );
    });

    it('counts all patients in a move against the destination capacity', () => {
        const group = {...booking, patientIds: [patientId, PatientId.generate()]};
        const overlaps = [existingBooking()];

        expect(findMemberConflict(group, overlaps, 3)).toBeNull();
        expect(findMemberConflict(group, overlaps, 2)).toBe('appointment.group_full');
    });
});

describe('room capacity', () => {
    it('rejects another patient at capacity', () => {
        const overlaps = [{startAt, endAt}];

        expect(exceedsRoomCapacity(booking, 1, overlaps, 1)).toBe(true);
        expect(exceedsRoomCapacity(booking, 1, overlaps, 2)).toBe(false);
        expect(exceedsRoomCapacity(booking, 2, overlaps, 2)).toBe(true);
        expect(exceedsRoomCapacity(booking, 3, [], 2)).toBe(true);
    });

    it('counts the peak number of patients at the same time', () => {
        const overlaps = [
            {startAt: new Date('2030-01-01T08:30:00.000Z'), endAt: midpoint},
            {startAt: midpoint, endAt: new Date('2030-01-01T10:30:00.000Z')},
        ];

        expect(exceedsRoomCapacity(booking, 1, overlaps, 2)).toBe(false);
    });
});
