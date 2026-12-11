import {randomUUID} from 'node:crypto';
import {Injectable} from '@nestjs/common';
import type * as PrismaClient from '@prisma/client';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {
    type PayoutRule,
    type PayoutRuleId,
    type ProfessionalPayout,
    type ProfessionalPayoutId,
    ProfessionalPayoutStatus,
} from '@domain/payout/entities';
import {PayoutListFilter, PayoutRepository, PayoutSource} from '@domain/payout/payout.repository';
import {decimalToNumber} from '@infrastructure/mappers/decimal';
import {PayoutMapper} from '@infrastructure/mappers/payout.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

type AppointmentInfo = {
    id: string;
    startAt: Date;
    procedureId: string | null;
    patient: {person: {name: string}};
    procedure: {name: string} | null;
};

const APPOINTMENT_SELECT = {
    id: true,
    startAt: true,
    procedureId: true,
    attendedByMemberId: true,
    patient: {select: {person: {select: {name: true}}}},
    procedure: {select: {name: true}},
} satisfies PrismaClient.Prisma.AppointmentSelect;

function describe(appointment: AppointmentInfo, suffix?: string): string {
    const what = appointment.procedure?.name ?? 'Atendimento';
    const day = appointment.startAt.toISOString().slice(0, 10).split('-').toReversed().join('/');

    return `${appointment.patient.person.name} · ${what} · ${day}${suffix ? ` · ${suffix}` : ''}`.slice(0, 255);
}

@Injectable()
export class PayoutPrismaRepository extends PrismaRepository implements PayoutRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: PayoutMapper
    ) {
        super(prismaProvider);
    }

    async findRuleById(id: PayoutRuleId): Promise<PayoutRule | null> {
        const row = await this.prisma.payoutRule.findUnique({where: {id: id.toString()}});

        return row === null ? null : this.mapper.ruleToDomain(row);
    }

    async listRules(clinicId: ClinicId, memberId?: ClinicMemberId): Promise<PayoutRule[]> {
        const rows = await this.prisma.payoutRule.findMany({
            where: {clinicId: clinicId.toString(), memberId: memberId?.toString()},
            orderBy: [{memberId: 'asc'}, {procedureId: 'asc'}, {insurancePlanId: 'asc'}],
        });

        return rows.map((row) => this.mapper.ruleToDomain(row));
    }

    async saveRule(rule: PayoutRule): Promise<void> {
        const data = this.mapper.ruleToPersistence(rule);

        await this.prisma.payoutRule.upsert({where: {id: data.id}, create: data, update: data});
    }

    async deleteRule(id: PayoutRuleId): Promise<void> {
        await this.prisma.payoutRule.delete({where: {id: id.toString()}});
    }

    async findById(id: ProfessionalPayoutId): Promise<ProfessionalPayout | null> {
        const row = await this.prisma.professionalPayout.findUnique({
            where: {id: id.toString()},
            include: {items: true},
        });

        return row === null ? null : this.mapper.toDomain(row);
    }

    async findClosed(clinicId: ClinicId, memberId: ClinicMemberId, period: string): Promise<ProfessionalPayout | null> {
        const row = await this.prisma.professionalPayout.findFirst({
            where: {
                clinicId: clinicId.toString(),
                memberId: memberId.toString(),
                period,
                status: ProfessionalPayoutStatus.CLOSED,
            },
            include: {items: true},
        });

        return row === null ? null : this.mapper.toDomain(row);
    }

    async list(filter: PayoutListFilter): Promise<ProfessionalPayout[]> {
        const rows = await this.prisma.professionalPayout.findMany({
            where: {clinicId: filter.clinicId.toString(), memberId: filter.memberId?.toString(), period: filter.period},
            include: {items: true},
            orderBy: [{period: 'desc'}, {closedAt: 'desc'}],
            take: 200,
        });

        return rows.map((row) => this.mapper.toDomain(row));
    }

    async save(payout: ProfessionalPayout): Promise<void> {
        const data = this.mapper.toPersistence(payout);
        const exists = (await this.prisma.professionalPayout.count({where: {id: data.id}})) > 0;

        await this.prisma.professionalPayout.upsert({where: {id: data.id}, create: data, update: data});

        if (!exists) {
            await this.prisma.payoutItem.createMany({
                data: payout.items.map((item) => ({id: randomUUID(), payoutId: data.id, ...item})),
            });
        }
    }

    async sources(clinicId: ClinicId, memberId: ClinicMemberId, from: Date, to: Date): Promise<PayoutSource[]> {
        const clinic = clinicId.toString();
        const member = memberId.toString();
        const bySource = new Map<string, PayoutSource>();

        const add = (
            key: string,
            base: Omit<PayoutSource, 'receivedCents' | 'feeCents'>,
            received: number,
            fee: number
        ) => {
            const current = bySource.get(key) ?? {...base, receivedCents: 0, feeCents: 0};

            current.receivedCents += received;
            current.feeCents += fee;
            bySource.set(key, current);
        };

        // 1. Recebimentos e estornos de consultas do profissional no mês.
        const movements = await this.prisma.accountMovement.findMany({
            where: {
                clinicId: clinic,
                movedAt: {gte: from, lt: to},
                category: {in: ['PAYMENT', 'REFUND']},
                entry: {originType: 'APPOINTMENT', appointmentPayment: {appointment: {attendedByMemberId: member}}},
            },
            include: {
                entry: {
                    include: {appointmentPayment: {include: {appointment: {select: APPOINTMENT_SELECT}}}},
                },
            },
        });
        const fees = await this.feesOf(movements.map((movement) => movement.id));

        for (const movement of movements) {
            const payment = movement.entry?.appointmentPayment;

            if (!payment || !movement.entry) continue;

            const signed = movement.direction === 'IN' ? movement.amountCents : -movement.amountCents;

            add(
                `appt:${payment.appointment.id}`,
                {
                    appointmentId: payment.appointment.id,
                    occurredAt: payment.appointment.startAt,
                    description: describe(payment.appointment),
                    procedureId: payment.appointment.procedureId,
                    insurancePlanId: payment.insurancePlanId,
                    fullCents: movement.entry.amountCents,
                },
                signed,
                fees.get(movement.id) ?? 0
            );
        }

        // 2. Guias de convênio pagas no mês (valor aprovado, já sem glosa).
        const claimMovements = await this.prisma.accountMovement.findMany({
            where: {
                clinicId: clinic,
                movedAt: {gte: from, lt: to},
                category: {in: ['PAYMENT', 'REFUND']},
                entry: {originType: 'INSURANCE_CLAIM'},
            },
            include: {entry: true},
        });
        const claimIds = [...new Set(claimMovements.flatMap((movement) => movement.entry?.originId ?? []))];
        const claims =
            claimIds.length === 0
                ? []
                : await this.prisma.insuranceClaim.findMany({
                      where: {id: {in: claimIds}, appointmentPayment: {appointment: {attendedByMemberId: member}}},
                      include: {appointmentPayment: {include: {appointment: {select: APPOINTMENT_SELECT}}}},
                  });
        const claimById = new Map(claims.map((claim) => [claim.id, claim]));

        for (const movement of claimMovements) {
            const claim = movement.entry?.originId ? claimById.get(movement.entry.originId) : undefined;

            if (!claim || !movement.entry) continue;

            const {appointment} = claim.appointmentPayment;

            add(
                `claim:${claim.id}`,
                {
                    appointmentId: appointment.id,
                    occurredAt: appointment.startAt,
                    description: describe(appointment, 'convênio'),
                    procedureId: appointment.procedureId,
                    insurancePlanId: claim.insurancePlanId,
                    fullCents: Math.round(decimalToNumber(claim.submittedAmountBrl) * 100),
                },
                movement.direction === 'IN' ? movement.amountCents : -movement.amountCents,
                0
            );
        }

        // 3. Sessões de pacote e assinatura feitas no mês, pelo valor proporcional.
        const sessions = await this.prisma.appointmentPayment.findMany({
            where: {
                clinicId: clinic,
                paymentMethod: {in: ['PACKAGE', 'SUBSCRIPTION']},
                appointment: {
                    attendedByMemberId: member,
                    startAt: {gte: from, lt: to},
                    status: {notIn: ['CANCELLED', 'NO_SHOW', 'LEFT']},
                },
            },
            include: {
                appointment: {select: APPOINTMENT_SELECT},
                patientPackage: {select: {priceBrl: true, totalCredits: true}},
                patientSubscription: {select: {priceBrlSnapshot: true, monthlyQuotaSnapshot: true}},
            },
        });

        for (const session of sessions) {
            const value = sessionValue(session);
            const cents = Math.round(value * 100);

            add(
                `session:${session.appointment.id}`,
                {
                    appointmentId: session.appointment.id,
                    occurredAt: session.appointment.startAt,
                    description: describe(session.appointment, session.patientPackage ? 'pacote' : 'assinatura'),
                    procedureId: session.appointment.procedureId,
                    insurancePlanId: null,
                    fullCents: cents,
                },
                cents,
                0
            );
        }

        return [...bySource.values()];
    }

    private async feesOf(paymentIds: string[]): Promise<Map<string, number>> {
        if (paymentIds.length === 0) return new Map();

        const fees = await this.prisma.accountMovement.findMany({
            where: {category: 'FEE', reversesMovementId: {in: paymentIds}},
            select: {reversesMovementId: true, amountCents: true},
        });
        const result = new Map<string, number>();

        for (const fee of fees) {
            if (fee.reversesMovementId === null) continue;

            result.set(fee.reversesMovementId, (result.get(fee.reversesMovementId) ?? 0) + fee.amountCents);
        }

        return result;
    }
}

/** Valor pro rata de uma sessão de pacote (preço ÷ créditos) ou de assinatura (preço ÷ cota mensal). */
function sessionValue(session: {
    patientPackage: {priceBrl: PrismaClient.Prisma.Decimal; totalCredits: number} | null;
    patientSubscription: {priceBrlSnapshot: PrismaClient.Prisma.Decimal; monthlyQuotaSnapshot: number} | null;
}): number {
    if (session.patientPackage) {
        return decimalToNumber(session.patientPackage.priceBrl) / Math.max(session.patientPackage.totalCredits, 1);
    }

    if (session.patientSubscription) {
        return (
            decimalToNumber(session.patientSubscription.priceBrlSnapshot) /
            Math.max(session.patientSubscription.monthlyQuotaSnapshot, 1)
        );
    }

    return 0;
}
