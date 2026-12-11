import {Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {toEnum, toEnumOrNull} from '@domain/@shared/utils';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {
    ReceptionTask,
    ReceptionTaskId,
    ReceptionTaskKind,
    ReceptionTaskResolution,
} from '@domain/reception-task/entities';
import {MapperWithoutDto} from '@infrastructure/mappers/mapper';

export type ReceptionTaskModel = PrismaClient.ReceptionTask;

@Injectable()
export class ReceptionTaskMapper extends MapperWithoutDto<ReceptionTask, ReceptionTaskModel> {
    toDomain(model: ReceptionTaskModel): ReceptionTask {
        return new ReceptionTask({
            id: ReceptionTaskId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            patientId: PatientId.from(model.patientId),
            appointmentId: model.appointmentId === null ? null : AppointmentId.from(model.appointmentId),
            attendedByMemberId:
                model.attendedByMemberId === null ? null : ClinicMemberId.from(model.attendedByMemberId),
            kind: toEnum(ReceptionTaskKind, model.kind),
            detail: model.detail,
            note: model.note,
            dueDate: model.dueDate,
            amountCents: model.amountCents,
            createdByMemberId: ClinicMemberId.from(model.createdByMemberId),
            resolution: toEnumOrNull(ReceptionTaskResolution, model.resolution),
            resolvedAt: model.resolvedAt,
            resolvedByMemberId:
                model.resolvedByMemberId === null ? null : ClinicMemberId.from(model.resolvedByMemberId),
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
        });
    }

    toPersistence(entity: ReceptionTask): ReceptionTaskModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            patientId: entity.patientId.toString(),
            appointmentId: entity.appointmentId?.toString() ?? null,
            attendedByMemberId: entity.attendedByMemberId?.toString() ?? null,
            kind: toEnum(PrismaClient.ReceptionTaskKind, entity.kind),
            detail: entity.detail,
            note: entity.note,
            dueDate: entity.dueDate,
            amountCents: entity.amountCents,
            createdByMemberId: entity.createdByMemberId.toString(),
            resolution: toEnumOrNull(PrismaClient.ReceptionTaskResolution, entity.resolution),
            resolvedAt: entity.resolvedAt,
            resolvedByMemberId: entity.resolvedByMemberId?.toString() ?? null,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }
}
