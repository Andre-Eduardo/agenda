import {Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {toEnum, toEnumArray} from '@domain/@shared/utils';
import {DocumentId, Email, Phone} from '@domain/@shared/value-objects';
import {Clinic, ClinicAccountType, ClinicId} from '@domain/clinic/entities';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {UserId} from '@domain/user/entities';
import {MapperWithoutDto} from '@infrastructure/mappers/mapper';

export type ClinicModel = PrismaClient.Clinic;

@Injectable()
export class ClinicMapper extends MapperWithoutDto<Clinic, ClinicModel> {
    toDomain(model: ClinicModel): Clinic {
        return new Clinic({
            id: ClinicId.from(model.id),
            name: model.name,
            createdByUserId: model.createdByUserId === null ? null : UserId.from(model.createdByUserId),
            documentId: model.documentId === null ? null : DocumentId.create(model.documentId),
            phone: model.phone === null ? null : Phone.create(model.phone),
            email: model.email === null ? null : Email.create(model.email),
            accountType: toEnum(ClinicAccountType, model.accountType),
            receptionEnabled: model.receptionEnabled,
            cashierEnabled: model.cashierEnabled,
            termsAcceptedAt: model.termsAcceptedAt ?? null,
            termsVersion: model.termsVersion ?? null,
            street: model.street ?? null,
            number: model.number ?? null,
            complement: model.complement ?? null,
            neighborhood: model.neighborhood ?? null,
            city: model.city ?? null,
            state: model.state ?? null,
            zipCode: model.zipCode ?? null,
            country: model.country ?? null,
            logoUrl: model.logoUrl ?? null,
            clinicSpecialties: toEnumArray(AiSpecialtyGroup, model.clinicSpecialties),
            roomManagementEnabled: model.roomManagementEnabled,
            triageRequired: model.triageRequired,
            createdAt: model.createdAt,
            updatedAt: model.updatedAt,
            deletedAt: model.deletedAt ?? null,
        });
    }

    toPersistence(entity: Clinic): ClinicModel {
        return {
            id: entity.id.toString(),
            name: entity.name,
            createdByUserId: entity.createdByUserId?.toString() ?? null,
            documentId: entity.documentId?.toString() ?? null,
            phone: entity.phone?.toString() ?? null,
            email: entity.email?.toString() ?? null,
            accountType: entity.accountType,
            receptionEnabled: entity.receptionEnabled,
            cashierEnabled: entity.cashierEnabled,
            termsAcceptedAt: entity.termsAcceptedAt,
            termsVersion: entity.termsVersion,
            street: entity.street,
            number: entity.number,
            complement: entity.complement,
            neighborhood: entity.neighborhood,
            city: entity.city,
            state: entity.state,
            zipCode: entity.zipCode,
            country: entity.country,
            logoUrl: entity.logoUrl,
            clinicSpecialties: entity.clinicSpecialties as PrismaClient.AiSpecialtyGroup[],
            roomManagementEnabled: entity.roomManagementEnabled,
            triageRequired: entity.triageRequired,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
            deletedAt: entity.deletedAt ?? null,
        };
    }
}
