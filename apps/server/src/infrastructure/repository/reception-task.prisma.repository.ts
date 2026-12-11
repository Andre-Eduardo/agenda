import {Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {type AttendanceOutcome, AttendanceOutcomeType} from '@domain/reception-task/attendance-outcome';
import type {ReceptionTask, ReceptionTaskId} from '@domain/reception-task/entities';
import {
    type ReceptionTaskFilter,
    ReceptionTaskRepository,
    type ReceptionTaskView,
} from '@domain/reception-task/reception-task.repository';
import {ReceptionTaskMapper} from '@infrastructure/mappers/reception-task.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

const viewInclude = {
    patient: {select: {person: {select: {name: true}}}},
    appointment: {select: {startAt: true}},
} satisfies PrismaClient.Prisma.ReceptionTaskInclude;

type ViewRow = PrismaClient.Prisma.ReceptionTaskGetPayload<{include: typeof viewInclude}>;

@Injectable()
export class ReceptionTaskPrismaRepository extends PrismaRepository implements ReceptionTaskRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: ReceptionTaskMapper
    ) {
        super(prismaProvider);
    }

    async findView(clinicId: ClinicId, id: ReceptionTaskId): Promise<ReceptionTaskView | null> {
        const row = await this.prisma.receptionTask.findFirst({
            where: {id: id.toString(), clinicId: clinicId.toString()},
            include: viewInclude,
        });

        return row === null ? null : this.toView(row);
    }

    async findOpenByAppointment(clinicId: ClinicId, appointmentId: AppointmentId): Promise<ReceptionTask[]> {
        const rows = await this.prisma.receptionTask.findMany({
            where: {clinicId: clinicId.toString(), appointmentId: appointmentId.toString(), resolution: null},
        });

        return rows.map((row) => this.mapper.toDomain(row));
    }

    async list(clinicId: ClinicId, filter: ReceptionTaskFilter): Promise<ReceptionTaskView[]> {
        const open = filter.status === 'open';
        const rows = await this.prisma.receptionTask.findMany({
            where: {
                clinicId: clinicId.toString(),
                resolution: open ? null : {not: null},
                patient: {deletedAt: null},
                attendedByMemberId:
                    filter.attendedByMemberIds === null
                        ? undefined
                        : {in: filter.attendedByMemberIds.map((memberId) => memberId.toString())},
                ...(filter.dueUntil === null ? {} : {OR: [{dueDate: null}, {dueDate: {lte: filter.dueUntil}}]}),
            },
            orderBy: open
                ? [{dueDate: {sort: 'asc', nulls: 'first'}}, {createdAt: 'asc'}, {id: 'asc'}]
                : [{resolvedAt: 'desc'}, {id: 'asc'}],
            take: filter.limit,
            include: viewInclude,
        });

        return rows.map((row) => this.toView(row));
    }

    private toView({patient, appointment, ...row}: ViewRow): ReceptionTaskView {
        return {
            task: this.mapper.toDomain(row),
            patientName: patient.person.name,
            appointmentStartAt: appointment?.startAt ?? null,
        };
    }

    async save(task: ReceptionTask): Promise<void> {
        const data = this.mapper.toPersistence(task);

        await this.prisma.receptionTask.upsert({where: {id: data.id}, create: data, update: data});
    }

    async saveOutcome(
        clinicId: ClinicId,
        appointmentId: AppointmentId,
        recordedByMemberId: ClinicMemberId,
        outcome: AttendanceOutcome
    ): Promise<void> {
        const data = {
            clinicId: clinicId.toString(),
            type: toEnum(PrismaClient.AttendanceOutcomeType, outcome.type),
            returnInDays: outcome.returnInDays,
            referralTo: outcome.referralTo,
            message: outcome.message,
            recordedByMemberId: recordedByMemberId.toString(),
            recordedAt: new Date(),
        };

        await this.prisma.attendanceOutcome.upsert({
            where: {appointmentId: appointmentId.toString()},
            create: {appointmentId: appointmentId.toString(), ...data},
            update: data,
        });
    }

    async findOutcome(clinicId: ClinicId, appointmentId: AppointmentId): Promise<AttendanceOutcome | null> {
        const row = await this.prisma.attendanceOutcome.findFirst({
            where: {appointmentId: appointmentId.toString(), clinicId: clinicId.toString()},
        });

        if (row === null) return null;

        return {
            type: toEnum(AttendanceOutcomeType, row.type),
            returnInDays: row.returnInDays,
            referralTo: row.referralTo,
            message: row.message,
        };
    }

    async hasReturnBooked(
        clinicId: ClinicId,
        task: Pick<ReceptionTask, 'patientId' | 'attendedByMemberId'>,
        createdAfter: Date,
        startsAfter: Date
    ): Promise<boolean> {
        const found = await this.prisma.appointment.findFirst({
            where: {
                clinicId: clinicId.toString(),
                patientId: task.patientId.toString(),
                attendedByMemberId: task.attendedByMemberId?.toString() ?? undefined,
                deletedAt: null,
                status: {notIn: ['CANCELLED']},
                createdAt: {gt: createdAfter},
                startAt: {gt: startsAfter},
            },
            select: {id: true},
        });

        return found !== null;
    }
}
