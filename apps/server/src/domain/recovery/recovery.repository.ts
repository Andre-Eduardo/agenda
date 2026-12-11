import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';
import type {RecoveryAction, RecoveryQueue} from '@domain/recovery/entities';
import type {RecoveryWindows} from '@domain/recovery/recovery-windows';

/** Agendas visíveis ao usuário. `null` = todas as agendas da clínica. */
export type RecoveryScope = readonly ClinicMemberId[] | null;

/** Item de uma fila: calculado na hora, nunca persistido. */
export type RecoveryItem = {
    queue: RecoveryQueue;
    patientId: PatientId;
    patientName: string;
    patientPhone: string | null;
    patientEmail: string | null;
    /** Consulta que pôs o paciente na fila (a falta, o último atendimento ou a consulta a confirmar). */
    appointmentId: AppointmentId | null;
    attendedByMemberId: ClinicMemberId | null;
    /**
     * NO_SHOW: dia da falta. OVERDUE_RETURN: data em que o retorno venceu.
     * UNCONFIRMED: início da consulta.
     */
    referenceAt: Date;
    procedureName: string | null;
    /** Valor potencial (preço do procedimento), para priorizar. */
    valueCents: number | null;
};

export type RecoverySummary = Record<RecoveryQueue, {count: number; valueCents: number}>;

export interface RecoveryRepository {
    list(
        clinicId: ClinicId,
        queue: RecoveryQueue,
        scope: RecoveryScope,
        windows: RecoveryWindows,
        limit: number
    ): Promise<{total: number; valueCents: number; items: RecoveryItem[]}>;

    summary(clinicId: ClinicId, scope: RecoveryScope, windows: RecoveryWindows): Promise<RecoverySummary>;

    /** O item atual da fila para o paciente (ou a consulta, na fila de não confirmadas), se houver. */
    findItem(
        clinicId: ClinicId,
        queue: RecoveryQueue,
        patientId: PatientId,
        appointmentId: AppointmentId | null,
        windows: RecoveryWindows
    ): Promise<RecoveryItem | null>;

    saveAction(action: RecoveryAction): Promise<void>;
}

export abstract class RecoveryRepository {}
