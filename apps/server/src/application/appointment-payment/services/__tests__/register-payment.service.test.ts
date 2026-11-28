import {mock} from 'jest-mock-extended';
import {RegisterPaymentService} from '@application/appointment-payment/services/register-payment.service';
import type {Actor} from '@domain/@shared/actor';
import {InvalidInputException} from '@domain/@shared/exceptions';
import {AtomicExecutor} from '@domain/@shared/repository';
import {AppointmentPaymentRepository} from '@domain/appointment-payment/appointment-payment.repository';
import {AppointmentPaymentStatus, PaymentMethod} from '@domain/appointment-payment/entities';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {Appointment, AppointmentStatus, AppointmentType} from '@domain/appointment/entities';
import {CashierGate} from '@domain/cashier/services';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {FinancialAccountType} from '@domain/financial-account/entities';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import type {CardRepository} from '@domain/financial-entry/card.repository';
import {FinancialEntry, FinancialEntryExceptions} from '@domain/financial-entry/entities';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';
import {AppointmentLedger, FinancialLedger} from '@domain/financial-entry/services';
import {InsuranceClaimRepository} from '@domain/insurance-claim/insurance-claim.repository';
import {InsurancePlanId} from '@domain/insurance-plan/entities';
import {PackagePlan, PackagePlanId} from '@domain/package-plan/entities';
import {PackagePlanRepository} from '@domain/package-plan/package-plan.repository';
import {PatientInsuranceEnrollment} from '@domain/patient-insurance-enrollment/entities';
import {PatientInsuranceEnrollmentRepository} from '@domain/patient-insurance-enrollment/patient-insurance-enrollment.repository';
import {PatientPackage, PatientPackageId} from '@domain/patient-package/entities';
import {PatientPackageCreditRepository} from '@domain/patient-package/patient-package-credit.repository';
import {PatientPackageRepository} from '@domain/patient-package/patient-package.repository';
import {PatientSubscriptionPlanId} from '@domain/patient-subscription-plan/entities';
import {PatientSubscription, PatientSubscriptionId} from '@domain/patient-subscription/entities';
import {PatientSubscriptionUsageRepository} from '@domain/patient-subscription/patient-subscription-usage.repository';
import {PatientSubscriptionRepository} from '@domain/patient-subscription/patient-subscription.repository';
import {PatientId} from '@domain/patient/entities';
import {PatientRepository} from '@domain/patient/patient.repository';

describe('RegisterPaymentService', () => {
    const clinicId = ClinicId.generate();
    const patientId = PatientId.generate();
    const actor = {
        userId: null,
        clinicId,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    } as unknown as Actor;

    let appointmentRepository: ReturnType<typeof mock<AppointmentRepository>>;
    let appointmentPaymentRepository: ReturnType<typeof mock<AppointmentPaymentRepository>>;
    let patientRepository: ReturnType<typeof mock<PatientRepository>>;
    let patientInsuranceEnrollmentRepository: ReturnType<typeof mock<PatientInsuranceEnrollmentRepository>>;
    let insuranceClaimRepository: ReturnType<typeof mock<InsuranceClaimRepository>>;
    let patientPackageRepository: ReturnType<typeof mock<PatientPackageRepository>>;
    let packagePlanRepository: ReturnType<typeof mock<PackagePlanRepository>>;
    let patientPackageCreditRepository: ReturnType<typeof mock<PatientPackageCreditRepository>>;
    let patientSubscriptionRepository: ReturnType<typeof mock<PatientSubscriptionRepository>>;
    let patientSubscriptionUsageRepository: ReturnType<typeof mock<PatientSubscriptionUsageRepository>>;
    let eventDispatcher: ReturnType<typeof mock<EventDispatcher>>;
    let financialAccountRepository: ReturnType<typeof mock<FinancialAccountRepository>>;
    let financialEntryRepository: ReturnType<typeof mock<FinancialEntryRepository>>;
    let atomicExecutor: ReturnType<typeof mock<AtomicExecutor>>;
    let service: RegisterPaymentService;

    function createAppointment(): Appointment {
        return Appointment.create({
            clinicId,
            patientId,
            attendedByMemberId: ClinicMemberId.generate(),
            createdByMemberId: actor.clinicMemberId,
            startAt: new Date('2020-01-01T09:00:00.000Z'),
            endAt: new Date('2020-01-01T10:00:00.000Z'),
            durationMinutes: 60,
            type: AppointmentType.FIRST_VISIT,
            status: AppointmentStatus.COMPLETED,
        });
    }

    beforeEach(() => {
        appointmentRepository = mock<AppointmentRepository>();
        appointmentPaymentRepository = mock<AppointmentPaymentRepository>();
        patientRepository = mock<PatientRepository>();
        patientInsuranceEnrollmentRepository = mock<PatientInsuranceEnrollmentRepository>();
        insuranceClaimRepository = mock<InsuranceClaimRepository>();
        patientPackageRepository = mock<PatientPackageRepository>();
        packagePlanRepository = mock<PackagePlanRepository>();
        patientPackageCreditRepository = mock<PatientPackageCreditRepository>();
        patientSubscriptionRepository = mock<PatientSubscriptionRepository>();
        patientSubscriptionUsageRepository = mock<PatientSubscriptionUsageRepository>();
        eventDispatcher = mock<EventDispatcher>();
        financialAccountRepository = mock<FinancialAccountRepository>();
        financialEntryRepository = mock<FinancialEntryRepository>();
        financialEntryRepository.findByAppointmentPaymentId.mockResolvedValue(null);
        financialAccountRepository.findDefault.mockResolvedValue(null);
        atomicExecutor = mock<AtomicExecutor>();
        atomicExecutor.runAtomically.mockImplementation((callback) => callback());

        appointmentPaymentRepository.findByAppointmentId.mockResolvedValue(null);

        service = new RegisterPaymentService(
            appointmentRepository,
            appointmentPaymentRepository,
            patientRepository,
            patientInsuranceEnrollmentRepository,
            insuranceClaimRepository,
            patientPackageRepository,
            packagePlanRepository,
            patientPackageCreditRepository,
            patientSubscriptionRepository,
            patientSubscriptionUsageRepository,
            new AppointmentLedger(
                new FinancialLedger(
                    financialAccountRepository,
                    financialEntryRepository,
                    cashierGateWithoutModule(),
                    cardRepositoryWithoutFees()
                ),
                financialEntryRepository
            ),
            eventDispatcher
        );
        (service as unknown as {atomicExecutor: AtomicExecutor}).atomicExecutor = atomicExecutor;
    });

    it('should register a cash payment without creating an insurance claim', async () => {
        const appointment = createAppointment();

        appointmentRepository.findById.mockResolvedValue(appointment);

        const result = await service.execute({
            actor,
            payload: {
                appointmentId: appointment.id,
                paymentMethod: PaymentMethod.CASH,
                amountBrl: 150,
                status: AppointmentPaymentStatus.PAID,
                insurancePlanId: null,
                insuranceAuthCode: null,
                notes: null,
            },
        });

        expect(result.paymentMethod).toBe(PaymentMethod.CASH);
        expect(appointmentPaymentRepository.save).toHaveBeenCalled();
        expect(insuranceClaimRepository.save).not.toHaveBeenCalled();
    });

    it('should create an insurance claim when paymentMethod is INSURANCE and the patient is enrolled', async () => {
        const appointment = createAppointment();
        const insurancePlanId = InsurancePlanId.generate();
        const enrollment = PatientInsuranceEnrollment.create({
            clinicId,
            patientId,
            insurancePlanId,
        });

        appointmentRepository.findById.mockResolvedValue(appointment);
        patientInsuranceEnrollmentRepository.findByPatientAndPlan.mockResolvedValue(enrollment);

        const result = await service.execute({
            actor,
            payload: {
                appointmentId: appointment.id,
                paymentMethod: PaymentMethod.INSURANCE,
                amountBrl: 200,
                status: AppointmentPaymentStatus.PENDING,
                insurancePlanId,
                insuranceAuthCode: 'AUTH-123',
                notes: null,
            },
        });

        expect(result.paymentMethod).toBe(PaymentMethod.INSURANCE);
        expect(insuranceClaimRepository.save).toHaveBeenCalledTimes(1);
        const savedClaim = insuranceClaimRepository.save.mock.calls[0]?.[0];

        expect(savedClaim?.patientInsuranceEnrollmentId.equals(enrollment.id)).toBe(true);
        expect(savedClaim?.submittedAmountBrl).toBe(200);
        expect(savedClaim?.authorizationCode).toBe('AUTH-123');
    });

    it('should throw when paymentMethod is INSURANCE and the patient has no matching enrollment', async () => {
        const appointment = createAppointment();
        const insurancePlanId = InsurancePlanId.generate();

        appointmentRepository.findById.mockResolvedValue(appointment);
        patientInsuranceEnrollmentRepository.findByPatientAndPlan.mockResolvedValue(null);

        await expect(
            service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.INSURANCE,
                    amountBrl: 200,
                    status: AppointmentPaymentStatus.PENDING,
                    insurancePlanId,
                    insuranceAuthCode: null,
                    notes: null,
                },
            })
        ).rejects.toThrow();

        expect(appointmentPaymentRepository.save).not.toHaveBeenCalled();
    });

    it('should throw when a payment already exists for the appointment', async () => {
        const appointment = createAppointment();

        appointmentRepository.findById.mockResolvedValue(appointment);
        appointmentPaymentRepository.findByAppointmentId.mockResolvedValue(
            {} as Awaited<ReturnType<AppointmentPaymentRepository['findByAppointmentId']>>
        );

        await expect(
            service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.CASH,
                    amountBrl: 100,
                    status: AppointmentPaymentStatus.PAID,
                    insurancePlanId: null,
                    insuranceAuthCode: null,
                    notes: null,
                },
            })
        ).rejects.toThrow();
    });

    it('should consume a package credit and record it in the ledger when paymentMethod is PACKAGE', async () => {
        const appointment = createAppointment();
        const patientPackage = PatientPackage.create({
            clinicId,
            patientId,
            packagePlanId: PackagePlanId.generate(),
            planNameSnapshot: '10 sessões',
            totalCredits: 10,
            priceBrl: 1000,
            purchasedAt: new Date('2020-01-01T00:00:00.000Z'),
            paymentMethod: PaymentMethod.CASH,
            soldByMemberId: ClinicMemberId.generate(),
        });

        appointmentRepository.findById.mockResolvedValue(appointment);
        patientPackageRepository.findById.mockResolvedValue(patientPackage);
        packagePlanRepository.findById.mockResolvedValue(
            PackagePlan.create({
                clinicId,
                name: '10 sessões',
                description: null,
                totalCredits: 10,
                priceBrl: 1000,
                validityDays: null,
            })
        );
        patientPackageRepository.consumeCredit.mockResolvedValue({remainingCredits: 9});

        const result = await service.execute({
            actor,
            payload: {
                appointmentId: appointment.id,
                paymentMethod: PaymentMethod.PACKAGE,
                amountBrl: 100,
                status: AppointmentPaymentStatus.PAID,
                insurancePlanId: null,
                insuranceAuthCode: null,
                patientPackageId: patientPackage.id,
                notes: null,
            },
        });

        expect(result.paymentMethod).toBe(PaymentMethod.PACKAGE);
        expect(patientPackageRepository.consumeCredit).toHaveBeenCalledWith(patientPackage.id);
        expect(patientPackageCreditRepository.save).toHaveBeenCalledTimes(1);
        const savedCredit = patientPackageCreditRepository.save.mock.calls[0]?.[0];

        expect(savedCredit?.delta).toBe(-1);
        expect(savedCredit?.balanceAfter).toBe(9);
    });

    it('should throw when paymentMethod is PACKAGE and the appointment is not COMPLETED', async () => {
        const appointment = Appointment.create({
            clinicId,
            patientId,
            attendedByMemberId: ClinicMemberId.generate(),
            createdByMemberId: actor.clinicMemberId,
            startAt: new Date('2020-01-01T09:00:00.000Z'),
            endAt: new Date('2020-01-01T10:00:00.000Z'),
            durationMinutes: 60,
            type: AppointmentType.FIRST_VISIT,
            status: AppointmentStatus.SCHEDULED,
        });

        appointmentRepository.findById.mockResolvedValue(appointment);

        await expect(
            service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.PACKAGE,
                    amountBrl: 100,
                    status: AppointmentPaymentStatus.PAID,
                    insurancePlanId: null,
                    insuranceAuthCode: null,
                    patientPackageId: PatientPackageId.generate(),
                    notes: null,
                },
            })
        ).rejects.toThrow();

        expect(patientPackageRepository.consumeCredit).not.toHaveBeenCalled();
    });

    it('should throw when the package has no credits left', async () => {
        const appointment = createAppointment();
        const patientPackage = PatientPackage.create({
            clinicId,
            patientId,
            packagePlanId: PackagePlanId.generate(),
            planNameSnapshot: '10 sessões',
            totalCredits: 10,
            priceBrl: 1000,
            purchasedAt: new Date('2020-01-01T00:00:00.000Z'),
            paymentMethod: PaymentMethod.CASH,
            soldByMemberId: ClinicMemberId.generate(),
        });

        appointmentRepository.findById.mockResolvedValue(appointment);
        patientPackageRepository.findById.mockResolvedValue(patientPackage);
        packagePlanRepository.findById.mockResolvedValue(
            PackagePlan.create({
                clinicId,
                name: '10 sessões',
                description: null,
                totalCredits: 10,
                priceBrl: 1000,
                validityDays: null,
            })
        );
        patientPackageRepository.consumeCredit.mockResolvedValue(null);

        await expect(
            service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.PACKAGE,
                    amountBrl: 100,
                    status: AppointmentPaymentStatus.PAID,
                    insurancePlanId: null,
                    insuranceAuthCode: null,
                    patientPackageId: patientPackage.id,
                    notes: null,
                },
            })
        ).rejects.toThrow();

        expect(patientPackageCreditRepository.save).not.toHaveBeenCalled();
    });

    it('should consume the subscription quota, lazily creating the period usage row, when paymentMethod is SUBSCRIPTION', async () => {
        const appointment = createAppointment();
        const subscription = PatientSubscription.create({
            clinicId,
            patientId,
            subscriptionPlanId: PatientSubscriptionPlanId.generate(),
            planNameSnapshot: 'Mensal 4 sessões',
            monthlyQuotaSnapshot: 4,
            priceBrlSnapshot: 400,
            currentPeriodStart: new Date('2020-01-01T00:00:00.000Z'),
            currentPeriodEnd: new Date('2020-02-01T00:00:00.000Z'),
        });

        appointmentRepository.findById.mockResolvedValue(appointment);
        patientSubscriptionRepository.findById.mockResolvedValue(subscription);
        patientSubscriptionUsageRepository.findCurrentPeriod.mockResolvedValue(null);
        patientSubscriptionUsageRepository.consumeAppointment.mockResolvedValue({appointmentsUsed: 1});

        const result = await service.execute({
            actor,
            payload: {
                appointmentId: appointment.id,
                paymentMethod: PaymentMethod.SUBSCRIPTION,
                amountBrl: 100,
                status: AppointmentPaymentStatus.PAID,
                insurancePlanId: null,
                insuranceAuthCode: null,
                patientSubscriptionId: subscription.id,
                notes: null,
            },
        });

        expect(result.paymentMethod).toBe(PaymentMethod.SUBSCRIPTION);
        expect(patientSubscriptionUsageRepository.save).toHaveBeenCalledTimes(1);
        const savedUsage = patientSubscriptionUsageRepository.save.mock.calls[0]?.[0];

        expect(savedUsage?.quotaSnapshot).toBe(4);
        expect(patientSubscriptionUsageRepository.consumeAppointment).toHaveBeenCalledWith(savedUsage?.id);
    });

    it('should throw when the subscription quota is exhausted for the period', async () => {
        const appointment = createAppointment();
        const subscription = PatientSubscription.create({
            clinicId,
            patientId,
            subscriptionPlanId: PatientSubscriptionPlanId.generate(),
            planNameSnapshot: 'Mensal 4 sessões',
            monthlyQuotaSnapshot: 4,
            priceBrlSnapshot: 400,
            currentPeriodStart: new Date('2020-01-01T00:00:00.000Z'),
            currentPeriodEnd: new Date('2020-02-01T00:00:00.000Z'),
        });

        appointmentRepository.findById.mockResolvedValue(appointment);
        patientSubscriptionRepository.findById.mockResolvedValue(subscription);
        patientSubscriptionUsageRepository.findCurrentPeriod.mockResolvedValue(null);
        patientSubscriptionUsageRepository.consumeAppointment.mockResolvedValue(null);

        await expect(
            service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.SUBSCRIPTION,
                    amountBrl: 100,
                    status: AppointmentPaymentStatus.PAID,
                    insurancePlanId: null,
                    insuranceAuthCode: null,
                    patientSubscriptionId: subscription.id,
                    notes: null,
                },
            })
        ).rejects.toThrow();
    });

    it('should throw when paymentMethod is SUBSCRIPTION and the appointment is not COMPLETED', async () => {
        const appointment = Appointment.create({
            clinicId,
            patientId,
            attendedByMemberId: ClinicMemberId.generate(),
            createdByMemberId: actor.clinicMemberId,
            startAt: new Date('2020-01-01T09:00:00.000Z'),
            endAt: new Date('2020-01-01T10:00:00.000Z'),
            durationMinutes: 60,
            type: AppointmentType.FIRST_VISIT,
            status: AppointmentStatus.SCHEDULED,
        });

        appointmentRepository.findById.mockResolvedValue(appointment);

        await expect(
            service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.SUBSCRIPTION,
                    amountBrl: 100,
                    status: AppointmentPaymentStatus.PAID,
                    insurancePlanId: null,
                    insuranceAuthCode: null,
                    patientSubscriptionId: PatientSubscriptionId.generate(),
                    notes: null,
                },
            })
        ).rejects.toThrow();

        expect(patientSubscriptionUsageRepository.consumeAppointment).not.toHaveBeenCalled();
    });

    describe('ledger', () => {
        function savedEntries(): FinancialEntry[] {
            return financialEntryRepository.save.mock.calls.map(([entry]) => entry);
        }

        it('opens a receivable and records the cash received in the default cash drawer', async () => {
            const appointment = createAppointment();

            appointmentRepository.findById.mockResolvedValue(appointment);

            const result = await service.execute({
                actor,
                payload: {appointmentId: appointment.id, paymentMethod: PaymentMethod.CASH, amountBrl: 150.5},
            });

            const [account] = financialAccountRepository.save.mock.calls.map(([saved]) => saved);
            const entry = savedEntries().at(-1);

            expect(account.type).toBe(FinancialAccountType.CASH_DRAWER);
            expect(account.isDefault).toBe(true);
            expect(entry?.amountCents).toBe(15050);
            expect(entry?.movements).toHaveLength(1);
            expect(entry?.movements[0].accountId).toEqual(account.id);
            expect(entry?.competencyDate).toEqual(appointment.startAt);
            expect(result.status).toBe(AppointmentPaymentStatus.PAID);
        });

        it('splits the payment across methods and marks it MIXED once fully received', async () => {
            const appointment = createAppointment();

            appointmentRepository.findById.mockResolvedValue(appointment);

            const result = await service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.PIX,
                    amountBrl: 200,
                    parts: [
                        {paymentMethod: PaymentMethod.PIX, amountBrl: 120},
                        {paymentMethod: PaymentMethod.CREDIT_CARD, amountBrl: 80},
                    ],
                },
            });

            expect(result.paymentMethod).toBe(PaymentMethod.MIXED);
            expect(result.status).toBe(AppointmentPaymentStatus.PAID);
            expect(
                savedEntries()
                    .at(-1)
                    ?.movements.map((movement) => movement.amountCents)
            ).toEqual([12000, 8000]);
        });

        it('keeps the payment pending when the parts do not reach the amount', async () => {
            const appointment = createAppointment();

            appointmentRepository.findById.mockResolvedValue(appointment);

            const result = await service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.PIX,
                    amountBrl: 200,
                    parts: [{paymentMethod: PaymentMethod.PIX, amountBrl: 50}],
                },
            });

            expect(result.status).toBe(AppointmentPaymentStatus.PENDING);
            expect(result.paymentMethod).toBe(PaymentMethod.PIX);
            expect(result.paidAt).toBeNull();
        });

        it('opens a receivable without movements for a pending payment', async () => {
            const appointment = createAppointment();

            appointmentRepository.findById.mockResolvedValue(appointment);

            await service.execute({
                actor,
                payload: {
                    appointmentId: appointment.id,
                    paymentMethod: PaymentMethod.PIX,
                    amountBrl: 90,
                    status: AppointmentPaymentStatus.PENDING,
                },
            });

            expect(savedEntries().at(-1)?.movements).toEqual([]);
        });

        it('rejects parts for methods that do not move money', async () => {
            const appointment = createAppointment();

            appointmentRepository.findById.mockResolvedValue(appointment);

            await expect(
                service.execute({
                    actor,
                    payload: {
                        appointmentId: appointment.id,
                        paymentMethod: PaymentMethod.COURTESY,
                        parts: [{paymentMethod: PaymentMethod.PIX, amountBrl: 10}],
                    },
                })
            ).rejects.toThrowWithMessage(InvalidInputException, FinancialEntryExceptions.method_not_allowed);
        });

        it('keeps courtesy payments out of the ledger', async () => {
            const appointment = createAppointment();

            appointmentRepository.findById.mockResolvedValue(appointment);

            await service.execute({
                actor,
                payload: {appointmentId: appointment.id, paymentMethod: PaymentMethod.COURTESY},
            });

            expect(financialEntryRepository.save).not.toHaveBeenCalled();
        });
    });
});

function cashierGateWithoutModule(): CashierGate {
    const gate = mock<CashierGate>();

    gate.cashierForCounter.mockResolvedValue(null);

    return gate;
}

function cardRepositoryWithoutFees(): CardRepository {
    const repository = mock<CardRepository>();

    repository.findRule.mockResolvedValue(null);
    repository.findReceivablesByPayments.mockResolvedValue([]);

    return repository;
}
