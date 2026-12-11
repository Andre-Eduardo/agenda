import {Inject, Injectable} from '@nestjs/common';
import type {Prisma} from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {type AppointmentRevenue, projectAppointmentRevenue} from '@domain/appointment-payment/appointment-revenue';
import {AppointmentPaymentStatus, PaymentMethod} from '@domain/appointment-payment/entities';
import {AppointmentStatus} from '@domain/appointment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {
    type AgendaDayCounts,
    type AgendaScope,
    DashboardRepository,
    type Interval,
    type PendingEvolution,
    type RecentArrival,
    type RecentPayment,
    type UnconfirmedSummary,
} from '@domain/dashboard/dashboard.repository';
import {revenuePaymentSelect, toRevenuePayment} from '@infrastructure/mappers/appointment-revenue.mapper';
import {decimalToNumber} from '@infrastructure/mappers/decimal';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

const COUNTED: AppointmentStatus[] = [
    AppointmentStatus.SCHEDULED,
    AppointmentStatus.CONFIRMED,
    AppointmentStatus.ARRIVED,
    AppointmentStatus.CALLED,
    AppointmentStatus.IN_PROGRESS,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.NO_SHOW,
    AppointmentStatus.LEFT,
];

@Injectable()
export class DashboardPrismaRepository extends PrismaRepository implements DashboardRepository {
    constructor(@Inject(PrismaProvider) prismaProvider: PrismaProvider) {
        super(prismaProvider);
    }

    private appointmentScope(clinicId: ClinicId, scope: AgendaScope): Prisma.AppointmentWhereInput {
        return {
            clinicId: clinicId.toString(),
            deletedAt: null,
            patient: {deletedAt: null},
            ...(scope === null ? {} : {attendedByMemberId: {in: scope.map((memberId) => memberId.toString())}}),
        };
    }

    async countAgenda(clinicId: ClinicId, scope: AgendaScope, {from, to}: Interval): Promise<AgendaDayCounts> {
        const groups = await this.prisma.appointment.groupBy({
            by: ['status'],
            where: {...this.appointmentScope(clinicId, scope), startAt: {gte: from, lt: to}, status: {in: COUNTED}},
            _count: {_all: true},
        });
        const count = (...statuses: AppointmentStatus[]) =>
            groups
                .filter((group) => statuses.includes(toEnum(AppointmentStatus, group.status)))
                .reduce((total, group) => total + group._count._all, 0);

        return {
            total: count(...COUNTED),
            waiting: count(AppointmentStatus.ARRIVED, AppointmentStatus.CALLED),
            inProgress: count(AppointmentStatus.IN_PROGRESS),
            completed: count(AppointmentStatus.COMPLETED),
            missed: count(AppointmentStatus.NO_SHOW, AppointmentStatus.LEFT),
            upcoming: count(AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED),
        };
    }

    async revenue(clinicId: ClinicId, scope: AgendaScope, {from, to}: Interval): Promise<AppointmentRevenue[]> {
        const rows = await this.prisma.appointment.findMany({
            where: {...this.appointmentScope(clinicId, scope), startAt: {gte: from, lt: to}},
            select: {status: true, procedurePriceInCents: true, payment: {select: revenuePaymentSelect}},
        });

        return rows.flatMap((row) => {
            const candidate = row.payment;
            const payment =
                candidate?.clinicId === clinicId.toString() && candidate.deletedAt === null ? candidate : null;
            const revenue = projectAppointmentRevenue(
                toEnum(AppointmentStatus, row.status),
                row.procedurePriceInCents,
                payment === null ? null : toRevenuePayment(payment)
            );

            return revenue === null ? [] : [revenue];
        });
    }

    async unconfirmed(clinicId: ClinicId, scope: AgendaScope, {from, to}: Interval): Promise<UnconfirmedSummary> {
        const result = await this.prisma.appointment.aggregate({
            where: {
                ...this.appointmentScope(clinicId, scope),
                startAt: {gte: from, lt: to},
                status: AppointmentStatus.SCHEDULED,
            },
            _count: {_all: true},
            _sum: {procedurePriceInCents: true},
        });

        return {count: result._count._all, valueCents: result._sum.procedurePriceInCents ?? 0};
    }

    async pendingEvolutions(
        clinicId: ClinicId,
        scope: AgendaScope,
        since: Date,
        limit: number
    ): Promise<{total: number; items: PendingEvolution[]}> {
        const where: Prisma.AppointmentWhereInput = {
            ...this.appointmentScope(clinicId, scope),
            status: AppointmentStatus.COMPLETED,
            startAt: {gte: since},
            records: {none: {deletedAt: null, signedAt: {not: null}}},
        };
        const [total, rows] = await Promise.all([
            this.prisma.appointment.count({where}),
            this.prisma.appointment.findMany({
                where,
                orderBy: [{startAt: 'asc'}, {id: 'asc'}],
                take: limit,
                select: {id: true, patientId: true, startAt: true, patient: {select: {person: {select: {name: true}}}}},
            }),
        ]);

        return {
            total,
            items: rows.map((row) => ({
                appointmentId: row.id,
                patientId: row.patientId,
                patientName: row.patient.person.name,
                startAt: row.startAt,
            })),
        };
    }

    async recentArrivals(
        clinicId: ClinicId,
        scope: AgendaScope,
        {from, to}: Interval,
        limit: number
    ): Promise<RecentArrival[]> {
        const rows = await this.prisma.appointment.findMany({
            where: {...this.appointmentScope(clinicId, scope), arrivedAt: {gte: from, lt: to}},
            orderBy: [{arrivedAt: 'desc'}, {id: 'asc'}],
            take: limit,
            select: {id: true, arrivedAt: true, patient: {select: {person: {select: {name: true}}}}},
        });

        return rows.flatMap((row) =>
            row.arrivedAt === null
                ? []
                : [{appointmentId: row.id, patientName: row.patient.person.name, arrivedAt: row.arrivedAt}]
        );
    }

    async recentPayments(
        clinicId: ClinicId,
        scope: AgendaScope,
        {from, to}: Interval,
        limit: number
    ): Promise<RecentPayment[]> {
        const rows = await this.prisma.appointmentPayment.findMany({
            where: {
                clinicId: clinicId.toString(),
                deletedAt: null,
                paidAt: {gte: from, lt: to},
                status: AppointmentPaymentStatus.PAID,
                appointment: this.appointmentScope(clinicId, scope),
            },
            orderBy: [{paidAt: 'desc'}, {id: 'asc'}],
            take: limit,
            select: {
                appointmentId: true,
                amountBrl: true,
                paymentMethod: true,
                status: true,
                paidAt: true,
                patient: {select: {person: {select: {name: true}}}},
            },
        });

        return rows.flatMap((row) =>
            row.paidAt === null
                ? []
                : [
                      {
                          appointmentId: row.appointmentId,
                          patientName: row.patient.person.name,
                          amountBrl: decimalToNumber(row.amountBrl),
                          paymentMethod: toEnum(PaymentMethod, row.paymentMethod),
                          status: toEnum(AppointmentPaymentStatus, row.status),
                          paidAt: row.paidAt,
                      },
                  ]
        );
    }

    countOpenReceptionTasks(clinicId: ClinicId, scope: AgendaScope): Promise<number> {
        return this.prisma.receptionTask.count({
            where: {
                clinicId: clinicId.toString(),
                resolution: null,
                patient: {deletedAt: null},
                ...(scope === null ? {} : {attendedByMemberId: {in: scope.map((memberId) => memberId.toString())}}),
            },
        });
    }
}
