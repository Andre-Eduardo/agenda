import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {ClinicHoliday, ClinicHolidayId} from '@domain/holiday/entities';
import {MapperWithoutDto} from '@infrastructure/mappers/mapper';

export type ClinicHolidayModel = PrismaClient.ClinicHoliday;

@Injectable()
export class ClinicHolidayMapper extends MapperWithoutDto<ClinicHoliday, ClinicHolidayModel> {
    toDomain(model: ClinicHolidayModel): ClinicHoliday {
        return new ClinicHoliday({
            id: ClinicHolidayId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            date: model.date.toISOString().slice(0, 10),
            name: model.name,
            blocksAgenda: model.blocksAgenda,
            createdByMemberId: ClinicMemberId.from(model.createdByMemberId),
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: model.deletedAt,
        });
    }

    toPersistence(entity: ClinicHoliday): ClinicHolidayModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            date: new Date(`${entity.date}T00:00:00.000Z`),
            name: entity.name,
            blocksAgenda: entity.blocksAgenda,
            createdByMemberId: entity.createdByMemberId.toString(),
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
            deletedAt: entity.deletedAt,
        };
    }
}
