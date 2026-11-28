import {Injectable, Logger} from '@nestjs/common';
import {Cron, CronExpression} from '@nestjs/schedule';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberRole} from '@domain/clinic-member/entities';
import {OriginEntries} from '@domain/financial-entry/services';
import {PatientSubscriptionRepository} from '@domain/patient-subscription/patient-subscription.repository';
import {PatientRepository} from '@domain/patient/patient.repository';

@Injectable()
export class RenewPatientSubscriptionsJob {
    private readonly logger = new Logger(RenewPatientSubscriptionsJob.name);

    constructor(
        private readonly subscriptionRepository: PatientSubscriptionRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly patientRepository: PatientRepository,
        private readonly originEntries: OriginEntries
    ) {}

    @Cron(CronExpression.EVERY_DAY_AT_1AM)
    async handle(): Promise<void> {
        const now = new Date();
        const renewable = await this.subscriptionRepository.findRenewable(now);

        for (const subscription of renewable) {
            const nextPeriodStart = subscription.currentPeriodEnd;
            const nextPeriodEnd = new Date(nextPeriodStart);

            nextPeriodEnd.setMonth(nextPeriodEnd.getMonth() + 1);

            subscription.renewPeriod(nextPeriodStart, nextPeriodEnd);
            await this.subscriptionRepository.save(subscription);
            await this.openMonthlyFee(subscription);
        }

        if (renewable.length > 0) {
            this.logger.log(`Renewed ${renewable.length} patient subscriptions`);
        }
    }

    /** Mensalidade do novo período em contas a receber, lançada em nome do dono da clínica. */
    private async openMonthlyFee(
        subscription: Awaited<ReturnType<PatientSubscriptionRepository['findRenewable']>>[number]
    ): Promise<void> {
        if (subscription.priceBrlSnapshot <= 0) return;

        try {
            const members = await this.clinicMemberRepository.findByClinicId(subscription.clinicId);
            const owner = members.find((member) => member.roles.includes(ClinicMemberRole.OWNER)) ?? members[0];

            if (owner === undefined) return;

            const patient = await this.patientRepository.findById(subscription.patientId, subscription.clinicId);

            await this.originEntries.subscriptionFee(subscription, patient?.name ?? null, owner.id);
        } catch (error) {
            this.logger.error(`Could not open the monthly fee of subscription ${subscription.id.toString()}`, error);
        }
    }
}
