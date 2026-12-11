import {Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {AppointmentSeries, AppointmentSeriesId, AppointmentSeriesStatus} from '@domain/appointment-series/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientPackageId} from '@domain/patient-package/entities';
import {PatientSubscriptionId} from '@domain/patient-subscription/entities';
import {PatientId} from '@domain/patient/entities';
import {MapperWithoutDto} from '@infrastructure/mappers/mapper';

export type AppointmentSeriesModel = PrismaClient.AppointmentSeries;

function toDateOnly(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
}

function fromDateOnly(value: Date): string {
    return value.toISOString().slice(0, 10);
}

@Injectable()
export class AppointmentSeriesMapper extends MapperWithoutDto<AppointmentSeries, AppointmentSeriesModel> {
    toDomain(model: AppointmentSeriesModel): AppointmentSeries {
        return new AppointmentSeries({
            id: AppointmentSeriesId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            patientId: PatientId.from(model.patientId),
            attendedByMemberId: ClinicMemberId.from(model.attendedByMemberId),
            createdByMemberId: ClinicMemberId.from(model.createdByMemberId),
            procedureId: model.procedureId,
            weekdays: model.weekdays,
            time: model.time,
            durationMinutes: model.durationMinutes,
            startDate: fromDateOnly(model.startDate),
            count: model.count,
            until: model.until === null ? null : fromDateOnly(model.until),
            skipHolidays: model.skipHolidays,
            totalSessions: model.totalSessions,
            patientPackageId: model.patientPackageId === null ? null : PatientPackageId.from(model.patientPackageId),
            patientSubscriptionId:
                model.patientSubscriptionId === null ? null : PatientSubscriptionId.from(model.patientSubscriptionId),
            status: toEnum(AppointmentSeriesStatus, model.status),
            canceledAt: model.canceledAt,
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: model.deletedAt,
        });
    }

    toPersistence(entity: AppointmentSeries): AppointmentSeriesModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            patientId: entity.patientId.toString(),
            attendedByMemberId: entity.attendedByMemberId.toString(),
            createdByMemberId: entity.createdByMemberId.toString(),
            procedureId: entity.procedureId,
            weekdays: entity.weekdays,
            time: entity.time,
            durationMinutes: entity.durationMinutes,
            startDate: toDateOnly(entity.startDate),
            count: entity.count,
            until: entity.until === null ? null : toDateOnly(entity.until),
            skipHolidays: entity.skipHolidays,
            totalSessions: entity.totalSessions,
            patientPackageId: entity.patientPackageId?.toString() ?? null,
            patientSubscriptionId: entity.patientSubscriptionId?.toString() ?? null,
            status: toEnum(PrismaClient.AppointmentSeriesStatus, entity.status),
            canceledAt: entity.canceledAt,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
            deletedAt: entity.deletedAt,
        };
    }
}
