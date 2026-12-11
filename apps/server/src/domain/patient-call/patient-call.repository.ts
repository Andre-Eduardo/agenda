import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';

export type PatientCallIdentity = {
    title: string;
    message: string;
    foregroundColor: string;
    backgroundColor: string;
    useClinicLogo: boolean;
    soundEnabled: boolean;
    showRecentCalls: boolean;
    displaySeconds: number;
    /** Falar o nome e o destino depois do som (F07). */
    voiceEnabled: boolean;
    /** Frase falada; {nome} e {destino} viram o que a TV mostra. null = padrão. */
    voiceTemplate: string | null;
};

export const defaultPatientCallIdentity: PatientCallIdentity = {
    title: 'Painel de chamada',
    message: 'Dirija-se ao local indicado',
    foregroundColor: '#FFFFFF',
    backgroundColor: '#17324D',
    useClinicLogo: true,
    soundEnabled: false,
    showRecentCalls: false,
    displaySeconds: 15,
    voiceEnabled: false,
    voiceTemplate: null,
};

export type PatientCallPanel = PatientCallIdentity & {
    enabled: boolean;
    publicToken: string | null;
    clinicLogoUrl: string | null;
};

export type PatientCallEntry = {
    appointmentId: string;
    arrivedAt: Date;
    callCount: number;
    destination: string | null;
};

export type PatientCallQueueItem = PatientCallEntry & {patientName: string};

export type RecentPatientCall = {
    patientName: string;
    destination: string;
};

export type PublicPatientCall = RecentPatientCall & {expiresAt: Date};

export type PublicPatientCallPanel = Omit<
    PatientCallIdentity,
    'useClinicLogo' | 'displaySeconds' | 'showRecentCalls'
> & {
    logoUrl: string | null;
    call: PublicPatientCall | null;
    recentCalls: RecentPatientCall[];
};

export interface PatientCallRepository {
    isEnabled(clinicId: ClinicId): Promise<boolean>;
    getPanel(clinicId: ClinicId): Promise<PatientCallPanel>;
    savePanel(clinicId: ClinicId, identity: PatientCallIdentity): Promise<PatientCallPanel>;
    publishPanel(clinicId: ClinicId): Promise<PatientCallPanel>;
    revokePanel(clinicId: ClinicId): Promise<PatientCallPanel>;
    getPublicPanel(token: string): Promise<PublicPatientCallPanel | null>;
    listQueue(clinicId: ClinicId, patientIds: PatientId[] | null): Promise<PatientCallQueueItem[]>;
    lockAppointment(clinicId: ClinicId, appointmentId: AppointmentId): Promise<void>;
    joinQueue(clinicId: ClinicId, appointmentId: AppointmentId, arrivedAt: Date): Promise<boolean>;
    /** Reabre a entrada fechada pela chamada, quando o paciente volta para a fila (F06). */
    reopenEntry(clinicId: ClinicId, appointmentId: AppointmentId): Promise<void>;
    findEntry(clinicId: ClinicId, appointmentId: AppointmentId): Promise<PatientCallEntry | null>;
    /** Entrada existe e não foi retirada da fila (pode estar fechada por já estar em atendimento). */
    isAnnounceable(clinicId: ClinicId, appointmentId: AppointmentId): Promise<boolean>;
    announce(
        clinicId: ClinicId,
        appointmentId: AppointmentId,
        actorMemberId: ClinicMemberId,
        destination: string
    ): Promise<PatientCallEntry>;
    remove(
        clinicId: ClinicId,
        appointmentId: AppointmentId,
        actorMemberId: ClinicMemberId,
        reason: string
    ): Promise<void>;
}

export const PatientCallRepository = Symbol('PatientCallRepository');
