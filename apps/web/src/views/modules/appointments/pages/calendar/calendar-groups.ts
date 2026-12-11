import type {AppointmentListItem, AppointmentStatus} from '@agenda-app/client';
import {toApptView, type ApptView} from '../../shared/appointment-helpers';

export type CalendarAppointment = ApptView & {
    group?: {label: string; members: AppointmentListItem[]};
};

export function occupiesSchedule(status: AppointmentStatus): boolean {
    return status !== 'CANCELLED' && status !== 'COMPLETED' && status !== 'NO_SHOW' && status !== 'LEFT';
}

export function groupCalendarAppointments(appointments: AppointmentListItem[]): CalendarAppointment[] {
    const groups = new Map<string, AppointmentListItem[]>();
    const blocks: CalendarAppointment[] = [];

    for (const appointment of appointments) {
        const {attendedByMemberId, startAt, endAt, procedure, status} = appointment;

        if (!procedure || !occupiesSchedule(status)) {
            blocks.push(toApptView(appointment));

            continue;
        }

        const key = JSON.stringify([attendedByMemberId, procedure.id, startAt, endAt]);
        const members = groups.get(key) ?? [];

        members.push(appointment);
        groups.set(key, members);
    }

    for (const members of groups.values()) {
        const first = members[0];
        const appointment = toApptView(first);

        if (first.maxConcurrentPatients > 1 || members.length > 1) {
            appointment.roomId = members.every((member) => member.roomId === first.roomId) ? first.roomId : null;
            blocks.push({
                ...appointment,
                group: {
                    label: `${first.procedure?.name} (${members.length}/${first.maxConcurrentPatients})`,
                    members,
                },
            });
        } else {
            blocks.push(appointment);
        }
    }

    return blocks;
}

export function matchesCalendarRoom(
    appointment: CalendarAppointment,
    matches: (roomId: string | null) => boolean
): boolean {
    return appointment.group
        ? appointment.group.members.some(({roomId}) => matches(roomId))
        : matches(appointment.roomId);
}
