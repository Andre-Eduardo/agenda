import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {RecoverySummaryDto} from '@application/recovery/dtos';
import {AppointmentPaymentStatus, PaymentMethod} from '@domain/appointment-payment/entities';
import type {
    AgendaDayCounts,
    PendingEvolution,
    RecentArrival,
    RecentPayment,
} from '@domain/dashboard/dashboard.repository';

@ApiSchema({name: 'DashboardAgenda'})
export class DashboardAgendaDto implements AgendaDayCounts {
    @ApiProperty({description: 'Appointments of the day, cancelled ones excluded'}) total: number;
    @ApiProperty({description: 'Arrived and waiting (ARRIVED or CALLED)'}) waiting: number;
    @ApiProperty() inProgress: number;
    @ApiProperty() completed: number;
    @ApiProperty({description: 'NO_SHOW or LEFT'}) missed: number;
    @ApiProperty({description: 'Not arrived yet (SCHEDULED or CONFIRMED)'}) upcoming: number;

    constructor(counts: AgendaDayCounts) {
        this.total = counts.total;
        this.waiting = counts.waiting;
        this.inProgress = counts.inProgress;
        this.completed = counts.completed;
        this.missed = counts.missed;
        this.upcoming = counts.upcoming;
    }
}

@ApiSchema({name: 'DashboardMoney'})
export class DashboardMoneyDto {
    @ApiProperty({description: "Expected revenue of today's appointments"}) expectedBrl: number;
    @ApiProperty({description: "Received for today's appointments"}) receivedBrl: number;
    @ApiProperty({description: "Still pending for today's appointments"}) pendingBrl: number;
    @ApiProperty({description: 'Appointments in the next 7 days not confirmed yet'}) unconfirmedCount: number;
    @ApiProperty({description: 'Value of the unconfirmed appointments in the next 7 days'}) unconfirmedBrl: number;

    constructor(props: DashboardMoneyDto) {
        this.expectedBrl = props.expectedBrl;
        this.receivedBrl = props.receivedBrl;
        this.pendingBrl = props.pendingBrl;
        this.unconfirmedCount = props.unconfirmedCount;
        this.unconfirmedBrl = props.unconfirmedBrl;
    }
}

@ApiSchema({name: 'DashboardPendingEvolution'})
export class DashboardPendingEvolutionDto {
    @ApiProperty({format: 'uuid'}) appointmentId: string;
    @ApiProperty({format: 'uuid'}) patientId: string;
    @ApiProperty() patientName: string;
    @ApiProperty({format: 'date-time'}) startAt: string;

    constructor(item: PendingEvolution) {
        this.appointmentId = item.appointmentId;
        this.patientId = item.patientId;
        this.patientName = item.patientName;
        this.startAt = item.startAt.toISOString();
    }
}

@ApiSchema({name: 'DashboardPendingEvolutions'})
export class DashboardPendingEvolutionsDto {
    @ApiProperty({description: 'Completed visits of the last 30 days without a signed record'}) total: number;
    @ApiProperty({type: () => [DashboardPendingEvolutionDto], description: 'Oldest first'})
    items: DashboardPendingEvolutionDto[];

    constructor(total: number, items: PendingEvolution[]) {
        this.total = total;
        this.items = items.map((item) => new DashboardPendingEvolutionDto(item));
    }
}

@ApiSchema({name: 'DashboardReceptionTasks'})
export class DashboardReceptionTasksDto {
    @ApiProperty() open: number;

    constructor(open: number) {
        this.open = open;
    }
}

@ApiSchema({name: 'DashboardArrival'})
export class DashboardArrivalDto {
    @ApiProperty({format: 'uuid'}) appointmentId: string;
    @ApiProperty() patientName: string;
    @ApiProperty({format: 'date-time'}) arrivedAt: string;

    constructor(item: RecentArrival) {
        this.appointmentId = item.appointmentId;
        this.patientName = item.patientName;
        this.arrivedAt = item.arrivedAt.toISOString();
    }
}

@ApiSchema({name: 'DashboardPayment'})
export class DashboardPaymentDto {
    @ApiProperty({format: 'uuid'}) appointmentId: string;
    @ApiProperty() patientName: string;
    @ApiProperty() amountBrl: number;
    @ApiProperty({enum: PaymentMethod, enumName: 'PaymentMethod'}) paymentMethod: PaymentMethod;
    @ApiProperty({enum: AppointmentPaymentStatus, enumName: 'AppointmentPaymentStatus'})
    status: AppointmentPaymentStatus;

    @ApiProperty({format: 'date-time'}) paidAt: string;

    constructor(item: RecentPayment) {
        this.appointmentId = item.appointmentId;
        this.patientName = item.patientName;
        this.amountBrl = item.amountBrl;
        this.paymentMethod = item.paymentMethod;
        this.status = item.status;
        this.paidAt = item.paidAt.toISOString();
    }
}

@ApiSchema({name: 'DashboardActivity'})
export class DashboardActivityDto {
    @ApiProperty({type: () => [DashboardArrivalDto]}) arrivals: DashboardArrivalDto[];
    @ApiProperty({type: () => [DashboardPaymentDto], nullable: true, description: 'Null without payment access'})
    payments: DashboardPaymentDto[] | null;

    constructor(arrivals: RecentArrival[], payments: RecentPayment[] | null) {
        this.arrivals = arrivals.map((item) => new DashboardArrivalDto(item));
        this.payments = payments === null ? null : payments.map((item) => new DashboardPaymentDto(item));
    }
}

/** Painel do dia (F11). Cada bloco é null quando o usuário não tem a permissão dele. */
@ApiSchema({name: 'TodayDashboard'})
export class TodayDashboardDto {
    @ApiProperty({format: 'date', description: 'Local date of the clinic'}) date: string;
    @ApiProperty({type: DashboardAgendaDto, nullable: true}) agenda: DashboardAgendaDto | null;
    @ApiProperty({type: DashboardMoneyDto, nullable: true}) money: DashboardMoneyDto | null;
    @ApiProperty({type: DashboardPendingEvolutionsDto, nullable: true})
    pendingEvolutions: DashboardPendingEvolutionsDto | null;

    @ApiProperty({type: DashboardReceptionTasksDto, nullable: true}) receptionTasks: DashboardReceptionTasksDto | null;
    @ApiProperty({type: DashboardActivityDto, nullable: true}) activity: DashboardActivityDto | null;
    @ApiProperty({type: RecoverySummaryDto, nullable: true, description: 'Recovery queues (F10)'})
    recovery: RecoverySummaryDto | null;

    constructor(props: TodayDashboardDto) {
        this.date = props.date;
        this.agenda = props.agenda;
        this.money = props.money;
        this.pendingEvolutions = props.pendingEvolutions;
        this.receptionTasks = props.receptionTasks;
        this.activity = props.activity;
        this.recovery = props.recovery;
    }
}
