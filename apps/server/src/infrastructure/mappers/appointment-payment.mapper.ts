import {Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {
    AppointmentPayment,
    AppointmentPaymentId,
    AppointmentPaymentStatus,
    PaymentMethod,
} from '@domain/appointment-payment/entities';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {InsurancePlanId} from '@domain/insurance-plan/entities';
import {PatientPackageId} from '@domain/patient-package/entities';
import {PatientSubscriptionId} from '@domain/patient-subscription/entities';
import {PatientId} from '@domain/patient/entities';
import {MapperWithoutDto} from '@infrastructure/mappers/mapper';
import {decimalToNumber, numberToDecimal} from '@infrastructure/mappers/decimal';

export type AppointmentPaymentModel = PrismaClient.AppointmentPayment;

@Injectable()
export class AppointmentPaymentMapper extends MapperWithoutDto<AppointmentPayment, AppointmentPaymentModel> {
    toDomain(model: AppointmentPaymentModel): AppointmentPayment {
        return new AppointmentPayment({
            ...model,
            id: AppointmentPaymentId.from(model.id),
            clinicId: ClinicId.from(model.clinicId),
            appointmentId: AppointmentId.from(model.appointmentId),
            patientId: PatientId.from(model.patientId),
            registeredByMemberId: ClinicMemberId.from(model.registeredByMemberId),
            paymentMethod: toEnum(PaymentMethod, model.paymentMethod),
            status: toEnum(AppointmentPaymentStatus, model.status),
            amountBrl: decimalToNumber(model.amountBrl),
            paidAt: model.paidAt ?? null,
            insurancePlanId: model.insurancePlanId ? InsurancePlanId.from(model.insurancePlanId) : null,
            insuranceAuthCode: model.insuranceAuthCode ?? null,
            patientPackageId: model.patientPackageId ? PatientPackageId.from(model.patientPackageId) : null,
            patientSubscriptionId: model.patientSubscriptionId
                ? PatientSubscriptionId.from(model.patientSubscriptionId)
                : null,
            notes: model.notes ?? null,
            deletedAt: null,
        });
    }

    toPersistence(entity: AppointmentPayment): AppointmentPaymentModel {
        return {
            id: entity.id.toString(),
            clinicId: entity.clinicId.toString(),
            appointmentId: entity.appointmentId.toString(),
            patientId: entity.patientId.toString(),
            registeredByMemberId: entity.registeredByMemberId.toString(),
            paymentMethod: entity.paymentMethod,
            status: entity.status,
            amountBrl: numberToDecimal(entity.amountBrl),
            paidAt: entity.paidAt,
            insurancePlanId: entity.insurancePlanId?.toString() ?? null,
            insuranceAuthCode: entity.insuranceAuthCode,
            patientPackageId: entity.patientPackageId?.toString() ?? null,
            patientSubscriptionId: entity.patientSubscriptionId?.toString() ?? null,
            notes: entity.notes,
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
            deletedAt: entity.deletedAt ?? null,
        };
    }
}
