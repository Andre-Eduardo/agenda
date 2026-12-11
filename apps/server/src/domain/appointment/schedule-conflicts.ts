import type {Appointment} from '@domain/appointment/entities';
import type {PatientId} from '@domain/patient/entities';

type Interval = {startAt: Date; endAt: Date};
type Booking = Interval & {procedure: {id: string} | null};
type GroupBooking = Booking & {patientIds: PatientId[]};

export function matchesGroup(booking: Booking, other: Booking): boolean {
    return (
        booking.procedure !== null &&
        booking.procedure.id === other.procedure?.id &&
        booking.startAt.getTime() === other.startAt.getTime() &&
        booking.endAt.getTime() === other.endAt.getTime()
    );
}

export function findMemberConflict(
    booking: GroupBooking,
    overlaps: ReadonlyArray<Pick<Appointment, 'startAt' | 'endAt' | 'procedure' | 'patientId'>>,
    capacity: number
): 'appointment.member_conflict' | 'appointment.patient_conflict' | 'appointment.group_full' | null {
    const occupancy = booking.patientIds.length + overlaps.length;

    if (
        occupancy > 1 &&
        (capacity <= 1 || !booking.procedure || overlaps.some((other) => !matchesGroup(booking, other)))
    ) {
        return 'appointment.member_conflict';
    }

    const patientIds = new Set(booking.patientIds.map((id) => id.toString()));

    if (
        patientIds.size !== booking.patientIds.length ||
        overlaps.some((other) => patientIds.has(other.patientId.toString()))
    ) {
        return 'appointment.patient_conflict';
    }

    return occupancy > capacity ? 'appointment.group_full' : null;
}

export function exceedsRoomCapacity(
    interval: Interval,
    patientsToAdd: number,
    overlaps: readonly Interval[],
    capacity: number
): boolean {
    let occupancy = patientsToAdd;

    return (
        occupancy > capacity ||
        overlaps
            .flatMap((other) => [
                {time: Math.max(other.startAt.getTime(), interval.startAt.getTime()), change: 1},
                {time: Math.min(other.endAt.getTime(), interval.endAt.getTime()), change: -1},
            ])
            // End times free a place before a new appointment starts at the same instant.
            .toSorted((a, b) => a.time - b.time || a.change - b.change)
            .some(({change}) => {
                occupancy += change;

                return occupancy > capacity;
            })
    );
}
