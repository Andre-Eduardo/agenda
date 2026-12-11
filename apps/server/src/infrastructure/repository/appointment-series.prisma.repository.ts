import {Injectable} from '@nestjs/common';
import {AppointmentSeriesRepository} from '@domain/appointment-series/appointment-series.repository';
import type {AppointmentSeries, AppointmentSeriesId} from '@domain/appointment-series/entities';
import type {Appointment} from '@domain/appointment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientPackageId} from '@domain/patient-package/entities';
import {AppointmentSeriesMapper} from '@infrastructure/mappers/appointment-series.mapper';
import {AppointmentMapper} from '@infrastructure/mappers/appointment.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class AppointmentSeriesPrismaRepository extends PrismaRepository implements AppointmentSeriesRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: AppointmentSeriesMapper,
        private readonly appointmentMapper: AppointmentMapper
    ) {
        super(prismaProvider);
    }

    async findById(clinicId: ClinicId, id: AppointmentSeriesId): Promise<AppointmentSeries | null> {
        const row = await this.prisma.appointmentSeries.findFirst({
            where: {id: id.toString(), clinicId: clinicId.toString(), deletedAt: null},
        });

        return row === null ? null : this.mapper.toDomain(row);
    }

    async findAppointments(clinicId: ClinicId, id: AppointmentSeriesId): Promise<Appointment[]> {
        const rows = await this.prisma.appointment.findMany({
            where: {seriesId: id.toString(), clinicId: clinicId.toString(), deletedAt: null},
            orderBy: [{seriesIndex: 'asc'}, {startAt: 'asc'}],
        });

        return rows.map((row) => this.appointmentMapper.toDomain(row));
    }

    countReservedPackageSessions(patientPackageId: PatientPackageId): Promise<number> {
        return this.prisma.appointment.count({
            where: {
                deletedAt: null,
                status: {in: ['SCHEDULED', 'CONFIRMED', 'ARRIVED', 'CALLED', 'IN_PROGRESS']},
                series: {patientPackageId: patientPackageId.toString(), deletedAt: null},
            },
        });
    }

    async save(series: AppointmentSeries): Promise<void> {
        const data = this.mapper.toPersistence(series);

        await this.prisma.appointmentSeries.upsert({where: {id: data.id}, create: data, update: data});
    }
}
