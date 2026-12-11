import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {AttendanceOutcome} from '@domain/reception-task/attendance-outcome';
import type {ReceptionTask, ReceptionTaskId} from '@domain/reception-task/entities';

export type ReceptionTaskStatusFilter = 'open' | 'resolved';

export type ReceptionTaskFilter = {
    status: ReceptionTaskStatusFilter;
    /** null = todas as agendas da clínica. */
    attendedByMemberIds: ClinicMemberId[] | null;
    /** Só tarefas com prazo até esta data (inclusive) ou sem prazo. */
    dueUntil: Date | null;
    limit: number;
};

/** Tarefa com os dados que a recepção precisa para agir (nomes e consulta de origem). */
export type ReceptionTaskView = {
    task: ReceptionTask;
    patientName: string;
    appointmentStartAt: Date | null;
};

export interface ReceptionTaskRepository {
    findView(clinicId: ClinicId, id: ReceptionTaskId): Promise<ReceptionTaskView | null>;
    findOpenByAppointment(clinicId: ClinicId, appointmentId: AppointmentId): Promise<ReceptionTask[]>;
    list(clinicId: ClinicId, filter: ReceptionTaskFilter): Promise<ReceptionTaskView[]>;
    save(task: ReceptionTask): Promise<void>;
    saveOutcome(
        clinicId: ClinicId,
        appointmentId: AppointmentId,
        recordedByMemberId: ClinicMemberId,
        outcome: AttendanceOutcome
    ): Promise<void>;
    findOutcome(clinicId: ClinicId, appointmentId: AppointmentId): Promise<AttendanceOutcome | null>;
    /**
     * Algum agendamento ativo (não cancelado nem excluído) do mesmo paciente com o mesmo profissional,
     * criado depois de `createdAfter` e marcado para depois de `startsAfter`: o retorno foi agendado.
     */
    hasReturnBooked(
        clinicId: ClinicId,
        task: Pick<ReceptionTask, 'patientId' | 'attendedByMemberId'>,
        createdAfter: Date,
        startsAfter: Date
    ): Promise<boolean>;
}

export abstract class ReceptionTaskRepository {}
