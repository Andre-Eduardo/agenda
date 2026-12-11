import {uuidv7} from 'uuidv7';
import type {AppointmentStatus, AppointmentType, Procedure} from '@prisma/client';
import {prisma} from './prisma';

export type CreateAppointmentEntry = {
    clinicId: string;
    patientId: string;
    memberId: string;
    startAt: Date;
    durationMinutes?: number;
    type?: AppointmentType;
    status?: AppointmentStatus;
    procedure?: Pick<Procedure, 'id' | 'name' | 'durationMinutes' | 'color' | 'priceInCents' | 'modality'>;
};

export async function createTestAppointment(entry: CreateAppointmentEntry) {
    const now = new Date();
    const durationMinutes = entry.durationMinutes ?? entry.procedure?.durationMinutes ?? 30;

    return prisma.appointment.create({
        data: {
            id: uuidv7(),
            clinicId: entry.clinicId,
            patientId: entry.patientId,
            attendedByMemberId: entry.memberId,
            createdByMemberId: entry.memberId,
            startAt: entry.startAt,
            endAt: new Date(entry.startAt.getTime() + durationMinutes * 60_000),
            durationMinutes,
            type: entry.type ?? 'RETURN',
            status: entry.status ?? 'SCHEDULED',
            procedureId: entry.procedure?.id,
            procedureName: entry.procedure?.name,
            procedureColor: entry.procedure?.color,
            procedurePriceInCents: entry.procedure?.priceInCents,
            procedureModality: entry.procedure?.modality,
            createdAt: now,
            updatedAt: now,
        },
    });
}
