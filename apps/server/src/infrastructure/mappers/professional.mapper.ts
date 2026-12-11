import {Injectable} from '@nestjs/common';
import PrismaClient from '@prisma/client';
import {ProfessionalDto} from '@application/professional/dtos/professional.dto';
import {toEnum, toEnumOrNull} from '@domain/@shared/utils';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {CouncilKind, ProfessionKind} from '@domain/professional-profile/entities';
import {Professional, ProfessionalId} from '@domain/professional/entities';
import {RoomId} from '@domain/room/entities';
import {MapperWithDto} from '@infrastructure/mappers/mapper';

export type ProfessionalReadModel = PrismaClient.Professional;
export type ProfessionalWriteModel = PrismaClient.Professional;

@Injectable()
export class ProfessionalMapper extends MapperWithDto<
    Professional,
    ProfessionalReadModel,
    ProfessionalDto,
    ProfessionalWriteModel
> {
    toDomain(model: ProfessionalReadModel): Professional {
        return new Professional({
            id: ProfessionalId.from(model.id),
            clinicMemberId: ClinicMemberId.from(model.clinicMemberId),
            registrationNumber: model.registrationNumber,
            specialty: model.specialty,
            specialtyNormalized: toEnumOrNull(AiSpecialtyGroup, model.specialtyNormalized),
            defaultRoomId: model.defaultRoomId === null ? null : RoomId.from(model.defaultRoomId),
            professionKind: toEnum(ProfessionKind, model.professionKind),
            council: toEnumOrNull(CouncilKind, model.council),
            councilState: model.councilState,
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: model.deletedAt ?? null,
        });
    }

    toPersistence(entity: Professional): ProfessionalWriteModel {
        return {
            id: entity.id.toString(),
            clinicMemberId: entity.clinicMemberId.toString(),
            registrationNumber: entity.registrationNumber,
            specialty: entity.specialty,
            specialtyNormalized: toEnumOrNull(PrismaClient.AiSpecialtyGroup, entity.specialtyNormalized),
            defaultRoomId: entity.defaultRoomId?.toString() ?? null,
            professionKind: toEnum(PrismaClient.ProfessionKind, entity.professionKind),
            council: toEnumOrNull(PrismaClient.CouncilKind, entity.council),
            councilState: entity.councilState,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
            deletedAt: entity.deletedAt ?? null,
        };
    }

    toDto(entity: Professional): ProfessionalDto {
        return new ProfessionalDto(entity);
    }
}
