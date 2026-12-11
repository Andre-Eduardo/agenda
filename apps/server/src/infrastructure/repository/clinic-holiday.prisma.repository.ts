import {Injectable} from '@nestjs/common';
import type {ClinicId} from '@domain/clinic/entities';
import {ClinicHolidayRepository} from '@domain/holiday/clinic-holiday.repository';
import type {ClinicHoliday, ClinicHolidayId} from '@domain/holiday/entities';
import {ClinicHolidayMapper} from '@infrastructure/mappers/clinic-holiday.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class ClinicHolidayPrismaRepository extends PrismaRepository implements ClinicHolidayRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: ClinicHolidayMapper
    ) {
        super(prismaProvider);
    }

    async findById(clinicId: ClinicId, id: ClinicHolidayId): Promise<ClinicHoliday | null> {
        const row = await this.prisma.clinicHoliday.findFirst({
            where: {id: id.toString(), clinicId: clinicId.toString(), deletedAt: null},
        });

        return row === null ? null : this.mapper.toDomain(row);
    }

    async listBetween(clinicId: ClinicId, from: string, to: string): Promise<ClinicHoliday[]> {
        const rows = await this.prisma.clinicHoliday.findMany({
            where: {
                clinicId: clinicId.toString(),
                deletedAt: null,
                date: {gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T00:00:00.000Z`)},
            },
            orderBy: [{date: 'asc'}, {name: 'asc'}],
        });

        return rows.map((row) => this.mapper.toDomain(row));
    }

    async save(holiday: ClinicHoliday): Promise<void> {
        const data = this.mapper.toPersistence(holiday);

        await this.prisma.clinicHoliday.upsert({where: {id: data.id}, create: data, update: data});
    }

    async delete(id: ClinicHolidayId): Promise<void> {
        await this.prisma.clinicHoliday.updateMany({
            where: {id: id.toString(), deletedAt: null},
            data: this.softDeleteData(),
        });
    }
}
