import type {AppointmentRevenue} from '@domain/appointment-payment/appointment-revenue';
import type {AppointmentPaymentStatus, PaymentMethod} from '@domain/appointment-payment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';

/** Agendas visíveis ao usuário. `null` = todas as agendas da clínica. */
export type AgendaScope = readonly ClinicMemberId[] | null;

export type Interval = {from: Date; to: Date};

export type AgendaDayCounts = {
    /** Consultas não canceladas no período. */
    total: number;
    /** Chegaram e aguardam (ARRIVED ou CALLED). */
    waiting: number;
    inProgress: number;
    completed: number;
    /** Faltaram ou foram embora sem atendimento (NO_SHOW ou LEFT). */
    missed: number;
    /** Ainda não chegaram (SCHEDULED ou CONFIRMED). */
    upcoming: number;
};

export type UnconfirmedSummary = {count: number; valueCents: number};

export type PendingEvolution = {
    appointmentId: string;
    patientId: string;
    patientName: string;
    startAt: Date;
};

export type RecentArrival = {
    appointmentId: string;
    patientName: string;
    arrivedAt: Date;
};

export type RecentPayment = {
    appointmentId: string;
    patientName: string;
    amountBrl: number;
    paymentMethod: PaymentMethod;
    status: AppointmentPaymentStatus;
    paidAt: Date;
};

/** Consultas do painel do dia (F11). Leituras agregadas, sempre limitadas à clínica e ao escopo. */
export interface DashboardRepository {
    countAgenda(clinicId: ClinicId, scope: AgendaScope, interval: Interval): Promise<AgendaDayCounts>;

    /** Receita projetada das consultas do período (mesma regra do relatório de receita). */
    revenue(clinicId: ClinicId, scope: AgendaScope, interval: Interval): Promise<AppointmentRevenue[]>;

    /** Consultas agendadas e ainda não confirmadas no período, com o valor do procedimento. */
    unconfirmed(clinicId: ClinicId, scope: AgendaScope, interval: Interval): Promise<UnconfirmedSummary>;

    /** Atendimentos finalizados desde `since` sem registro assinado ligado à consulta. */
    pendingEvolutions(
        clinicId: ClinicId,
        scope: AgendaScope,
        since: Date,
        limit: number
    ): Promise<{total: number; items: PendingEvolution[]}>;

    recentArrivals(clinicId: ClinicId, scope: AgendaScope, interval: Interval, limit: number): Promise<RecentArrival[]>;

    recentPayments(clinicId: ClinicId, scope: AgendaScope, interval: Interval, limit: number): Promise<RecentPayment[]>;

    countOpenReceptionTasks(clinicId: ClinicId, scope: AgendaScope): Promise<number>;
}

export abstract class DashboardRepository {}
