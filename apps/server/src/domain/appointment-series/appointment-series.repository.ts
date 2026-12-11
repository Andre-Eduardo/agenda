import type {AppointmentSeries, AppointmentSeriesId} from '@domain/appointment-series/entities';
import type {Appointment} from '@domain/appointment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientPackageId} from '@domain/patient-package/entities';

export interface AppointmentSeriesRepository {
    findById(clinicId: ClinicId, id: AppointmentSeriesId): Promise<AppointmentSeries | null>;

    /** Sessões da série, em ordem (`seriesIndex`). */
    findAppointments(clinicId: ClinicId, id: AppointmentSeriesId): Promise<Appointment[]>;

    /**
     * Sessões ainda por acontecer (agendadas, confirmadas ou em andamento) de séries ligadas ao
     * pacote. Elas já "reservam" créditos que só serão consumidos no pagamento.
     */
    countReservedPackageSessions(patientPackageId: PatientPackageId): Promise<number>;

    save(series: AppointmentSeries): Promise<void>;
}

export abstract class AppointmentSeriesRepository {}
