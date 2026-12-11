import {Injectable} from '@nestjs/common';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {
    DashboardActivityDto,
    DashboardAgendaDto,
    DashboardMoneyDto,
    DashboardPendingEvolutionsDto,
    DashboardReceptionTasksDto,
    TodayDashboardDto,
} from '@application/dashboard/dtos';
import {RecoverySummaryDto} from '@application/recovery/dtos';
import type {Actor} from '@domain/@shared/actor';
import {fromZonedParts, toZonedParts} from '@domain/@shared/utils';
import {brl, brlFromCents} from '@domain/appointment-payment/brl';
import {
    AppointmentPaymentPermission,
    AppointmentPermission,
    FinancialReportPermission,
    type Permission,
    ReceptionTaskPermission,
    RecordPermission,
    RecoveryPermission,
} from '@domain/auth';
import {Authorizer} from '@domain/auth/authorizer';
import {type AgendaScope, DashboardRepository, type Interval} from '@domain/dashboard/dashboard.repository';
import {recoveryWindows} from '@domain/recovery/recovery-windows';
import {RecoveryRepository} from '@domain/recovery/recovery.repository';

const DAY_MS = 86_400_000;
const PENDING_EVOLUTION_DAYS = 30;
const UNCONFIRMED_DAYS = 7;
const LIST_LIMIT = 5;

function addDays(date: string, days: number): string {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Painel do dia (F11): uma chamada monta todos os blocos. Cada bloco só vem para quem tem a
 * permissão dele e só conta as agendas que o usuário opera (mesmo escopo da fila de atendimento).
 */
@Injectable()
export class TodayDashboardService {
    constructor(
        private readonly dashboard: DashboardRepository,
        private readonly scope: AttendanceScope,
        private readonly authorizer: Authorizer,
        private readonly recovery: RecoveryRepository
    ) {}

    async get(actor: Actor, now: Date = new Date()): Promise<TodayDashboardDto> {
        const permissions = await this.authorizer.getPermissions(actor.clinicMemberId, actor.userId);
        const can = (permission: Permission) => permissions.has(permission);
        const agendas = await this.scope.operableAgendas(actor);
        const {date} = toZonedParts(now);
        const today: Interval = {from: fromZonedParts(date, '00:00'), to: fromZonedParts(addDays(date, 1), '00:00')};
        const {clinicId} = actor;

        const [agenda, money, pendingEvolutions, receptionTasks, activity, recovery] = await Promise.all([
            can(AppointmentPermission.VIEW) ? this.dashboard.countAgenda(clinicId, agendas, today) : null,
            can(FinancialReportPermission.VIEW) ? this.money(actor, agendas, today, date, now) : null,
            can(RecordPermission.CREATE) ? this.pendingEvolutions(actor, agendas, date) : null,
            can(ReceptionTaskPermission.VIEW) ? this.dashboard.countOpenReceptionTasks(clinicId, agendas) : null,
            can(AppointmentPermission.VIEW)
                ? this.activity(actor, agendas, today, can(AppointmentPaymentPermission.VIEW))
                : null,
            can(RecoveryPermission.VIEW) ? this.recoverySummary(actor, agendas, now) : null,
        ]);

        return new TodayDashboardDto({
            date,
            agenda: agenda === null ? null : new DashboardAgendaDto(agenda),
            money,
            pendingEvolutions,
            receptionTasks: receptionTasks === null ? null : new DashboardReceptionTasksDto(receptionTasks),
            activity,
            recovery,
        });
    }

    private async recoverySummary(actor: Actor, agendas: AgendaScope, now: Date): Promise<RecoverySummaryDto> {
        if (agendas !== null && agendas.length === 0) {
            const empty = {count: 0, valueCents: 0};

            return new RecoverySummaryDto({NO_SHOW: empty, OVERDUE_RETURN: empty, UNCONFIRMED: empty});
        }

        return new RecoverySummaryDto(await this.recovery.summary(actor.clinicId, agendas, recoveryWindows(now)));
    }

    private async money(
        actor: Actor,
        agendas: AgendaScope,
        today: Interval,
        date: string,
        now: Date
    ): Promise<DashboardMoneyDto> {
        const [revenue, unconfirmed] = await Promise.all([
            this.dashboard.revenue(actor.clinicId, agendas, today),
            this.dashboard.unconfirmed(actor.clinicId, agendas, {
                from: now,
                to: fromZonedParts(addDays(date, UNCONFIRMED_DAYS + 1), '00:00'),
            }),
        ]);
        let expected = brl(0);
        let received = brl(0);
        let pending = brl(0);

        for (const row of revenue) {
            expected = expected.plus(row.expectedBrl);
            received = received.plus(row.receivedBrl);
            pending = pending.plus(row.pendingBrl);
        }

        return new DashboardMoneyDto({
            expectedBrl: expected.toNumber(),
            receivedBrl: received.toNumber(),
            pendingBrl: pending.toNumber(),
            unconfirmedCount: unconfirmed.count,
            unconfirmedBrl: brlFromCents(unconfirmed.valueCents),
        });
    }

    /** O profissional vê só as próprias evoluções; OWNER e ADMIN veem o total da clínica. */
    private async pendingEvolutions(
        actor: Actor,
        agendas: AgendaScope,
        date: string
    ): Promise<DashboardPendingEvolutionsDto> {
        const scope = agendas === null ? null : [actor.clinicMemberId];
        const since = fromZonedParts(addDays(date, -PENDING_EVOLUTION_DAYS), '00:00');
        const {total, items} = await this.dashboard.pendingEvolutions(actor.clinicId, scope, since, LIST_LIMIT);

        return new DashboardPendingEvolutionsDto(total, items);
    }

    private async activity(
        actor: Actor,
        agendas: AgendaScope,
        today: Interval,
        canViewPayments: boolean
    ): Promise<DashboardActivityDto> {
        const [arrivals, payments] = await Promise.all([
            this.dashboard.recentArrivals(actor.clinicId, agendas, today, LIST_LIMIT),
            canViewPayments ? this.dashboard.recentPayments(actor.clinicId, agendas, today, LIST_LIMIT) : null,
        ]);

        return new DashboardActivityDto(arrivals, payments);
    }
}
