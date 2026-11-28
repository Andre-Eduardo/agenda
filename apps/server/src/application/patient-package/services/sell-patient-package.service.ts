import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {PatientPackageDto, SellPatientPackageDto} from '@application/patient-package/dtos';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {toEnum} from '@domain/@shared/utils';
import {centsFromBrl} from '@domain/appointment-payment/brl';
import {PaymentMethod} from '@domain/appointment-payment/entities';
import {EventDispatcher} from '@domain/event';
import {isLedgerPaymentMethod} from '@domain/financial-entry/entities';
import {FinancialLedger, OriginEntries} from '@domain/financial-entry/services';
import {PackagePlanRepository} from '@domain/package-plan/package-plan.repository';
import {PatientPackage} from '@domain/patient-package/entities';
import {PatientPackageRepository} from '@domain/patient-package/patient-package.repository';
import {PatientRepository} from '@domain/patient/patient.repository';

@Injectable()
export class SellPatientPackageService implements ApplicationService<SellPatientPackageDto, PatientPackageDto> {
    constructor(
        private readonly patientPackageRepository: PatientPackageRepository,
        private readonly packagePlanRepository: PackagePlanRepository,
        private readonly patientRepository: PatientRepository,
        private readonly originEntries: OriginEntries,
        private readonly financialLedger: FinancialLedger,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<SellPatientPackageDto>): Promise<PatientPackageDto> {
        const patient = await this.patientRepository.findById(payload.patientId, actor.clinicId);

        if (patient === null) {
            throw new ResourceNotFoundException('patient.not_found', payload.patientId.toString());
        }

        const plan = await this.packagePlanRepository.findById(payload.packagePlanId);

        if (plan === null || !plan.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException('package_plan.not_found', payload.packagePlanId.toString());
        }

        if (!plan.isActive) {
            throw new PreconditionException('package_plan.inactive');
        }

        const purchasedAt = new Date();
        const expiresAt =
            plan.validityDays !== null ? new Date(purchasedAt.getTime() + plan.validityDays * 86_400_000) : null;

        const patientPackage = PatientPackage.create({
            clinicId: actor.clinicId,
            patientId: payload.patientId,
            packagePlanId: plan.id,
            planNameSnapshot: plan.name,
            totalCredits: plan.totalCredits,
            priceBrl: plan.priceBrl,
            purchasedAt,
            expiresAt,
            paymentMethod: toEnum(PaymentMethod, payload.paymentMethod),
            paidAt: payload.paidAt ?? purchasedAt,
            soldByMemberId: actor.clinicMemberId,
        });

        await this.patientPackageRepository.save(patientPackage);

        // Livro-caixa: a venda vira um a receber; pago agora, a baixa passa pelo caixa.
        const method = patientPackage.paymentMethod;

        if (isLedgerPaymentMethod(method) && patientPackage.priceBrl > 0) {
            const entry = await this.originEntries.packageSale(patientPackage, patient.name, actor.clinicMemberId);

            if (payload.payLater !== true) {
                await this.financialLedger.receive(
                    entry,
                    [
                        {
                            paymentMethod: method,
                            amountCents: centsFromBrl(patientPackage.priceBrl),
                            accountId: payload.accountId ?? null,
                            installments: payload.installments ?? null,
                        },
                    ],
                    actor.clinicMemberId,
                    {movedAt: payload.paidAt ?? undefined}
                );
            }
        }

        this.eventDispatcher.dispatch(actor, patientPackage);

        return new PatientPackageDto(patientPackage);
    }
}
