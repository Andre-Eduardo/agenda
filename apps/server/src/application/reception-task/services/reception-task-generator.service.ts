import {Injectable} from '@nestjs/common';
import type {Actor} from '@domain/@shared/actor';
import {AppointmentPaymentRepository} from '@domain/appointment-payment/appointment-payment.repository';
import {projectAppointmentRevenue} from '@domain/appointment-payment/appointment-revenue';
import type {Appointment} from '@domain/appointment/entities';
import {
    type AttendanceOutcome,
    type OutcomeBilling,
    receptionTasksForOutcome,
} from '@domain/reception-task/attendance-outcome';
import {ReceptionTask} from '@domain/reception-task/entities';
import {ReceptionTaskRepository} from '@domain/reception-task/reception-task.repository';

/**
 * Gera as pendências da recepção quando um atendimento é concluído (F05). Roda na mesma transação
 * da conclusão. Não duplica: se já existe tarefa aberta do mesmo tipo para o agendamento, mantém a atual.
 */
@Injectable()
export class ReceptionTaskGenerator {
    constructor(
        private readonly tasks: ReceptionTaskRepository,
        private readonly payments: AppointmentPaymentRepository
    ) {}

    async onCompleted(actor: Actor, appointment: Appointment, outcome: AttendanceOutcome | null): Promise<void> {
        if (outcome !== null) {
            await this.tasks.saveOutcome(actor.clinicId, appointment.id, actor.clinicMemberId, outcome);
        }

        const now = new Date();
        const drafts = receptionTasksForOutcome(outcome, await this.billing(appointment), now);
        const open = await this.tasks.findOpenByAppointment(actor.clinicId, appointment.id);

        for (const draft of drafts) {
            if (open.some((task) => task.kind === draft.kind)) continue;

            await this.tasks.save(
                ReceptionTask.create(
                    {
                        ...draft,
                        clinicId: actor.clinicId,
                        patientId: appointment.patientId,
                        appointmentId: appointment.id,
                        attendedByMemberId: appointment.attendedByMemberId,
                        createdByMemberId: actor.clinicMemberId,
                    },
                    now
                )
            );
        }
    }

    /** Saldo pendente do atendimento, pela mesma projeção de receita da agenda. */
    async billing(appointment: Appointment): Promise<OutcomeBilling> {
        const payments = await this.payments.findRevenuePayments(appointment.clinicId, [appointment.id]);
        const revenue = projectAppointmentRevenue(
            appointment.status,
            appointment.procedure?.priceInCents ?? null,
            payments.get(appointment.id.toString()) ?? null
        );

        return {
            pendingCents: revenue === null ? 0 : Math.max(Math.round(revenue.pendingBrl * 100), 0),
            paymentMethod: revenue?.paymentMethod ?? null,
        };
    }
}
