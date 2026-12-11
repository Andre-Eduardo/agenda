import {AggregateRoot, type AllEntityProps, type EntityJson} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import {InvalidInputException} from '@domain/@shared/exceptions';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientPackageId} from '@domain/patient-package/entities';
import type {PatientSubscriptionId} from '@domain/patient-subscription/entities';
import type {PatientId} from '@domain/patient/entities';

export enum AppointmentSeriesStatus {
    ACTIVE = 'ACTIVE',
    CANCELLED = 'CANCELLED',
}

export type CreateAppointmentSeries = {
    clinicId: ClinicId;
    patientId: PatientId;
    attendedByMemberId: ClinicMemberId;
    createdByMemberId: ClinicMemberId;
    procedureId: string | null;
    weekdays: number[];
    /** Hora local de início (HH:mm). */
    time: string;
    durationMinutes: number;
    startDate: string;
    count: number | null;
    until: string | null;
    skipHolidays: boolean;
    /** Total de consultas efetivamente criadas. */
    totalSessions: number;
    patientPackageId: PatientPackageId | null;
    patientSubscriptionId: PatientSubscriptionId | null;
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Série de sessões (F18): um tratamento marcado de uma vez (ex.: 10 sessões, terça e quinta às 8h)
 * ou uma sessão semanal fixa. Cada sessão é uma `Appointment` com `seriesId` e `seriesIndex`.
 */
export class AppointmentSeries extends AggregateRoot<AppointmentSeriesId> {
    clinicId: ClinicId;
    patientId: PatientId;
    attendedByMemberId: ClinicMemberId;
    createdByMemberId: ClinicMemberId;
    procedureId: string | null;
    weekdays: number[];
    time: string;
    durationMinutes: number;
    startDate: string;
    count: number | null;
    until: string | null;
    skipHolidays: boolean;
    totalSessions: number;
    patientPackageId: PatientPackageId | null;
    patientSubscriptionId: PatientSubscriptionId | null;
    status: AppointmentSeriesStatus;
    canceledAt: Date | null;

    constructor(props: AllEntityProps<AppointmentSeries>) {
        super(props);
        this.clinicId = props.clinicId;
        this.patientId = props.patientId;
        this.attendedByMemberId = props.attendedByMemberId;
        this.createdByMemberId = props.createdByMemberId;
        this.procedureId = props.procedureId ?? null;
        this.weekdays = props.weekdays.toSorted((left, right) => left - right);
        this.time = props.time;
        this.durationMinutes = props.durationMinutes;
        this.startDate = props.startDate;
        this.count = props.count ?? null;
        this.until = props.until ?? null;
        this.skipHolidays = props.skipHolidays;
        this.totalSessions = props.totalSessions;
        this.patientPackageId = props.patientPackageId ?? null;
        this.patientSubscriptionId = props.patientSubscriptionId ?? null;
        this.status = props.status;
        this.canceledAt = props.canceledAt ?? null;
        this.validate();
    }

    static create(props: CreateAppointmentSeries): AppointmentSeries {
        const now = new Date();

        return new AppointmentSeries({
            ...props,
            id: AppointmentSeriesId.generate(),
            status: AppointmentSeriesStatus.ACTIVE,
            canceledAt: null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });
    }

    /** Encerra a série quando não sobra nenhuma sessão ativa (cancelar "todas" ou "esta e as próximas"). */
    cancel(now: Date = new Date()): void {
        if (this.status === AppointmentSeriesStatus.CANCELLED) return;

        this.status = AppointmentSeriesStatus.CANCELLED;
        this.canceledAt = now;
        this.update(now);
    }

    private validate(): void {
        if (!TIME_PATTERN.test(this.time)) {
            throw new InvalidInputException('appointment_series.invalid_time', [{field: 'time', reason: 'HH:mm'}]);
        }

        if (!Number.isInteger(this.durationMinutes) || this.durationMinutes < 1 || this.durationMinutes > 720) {
            throw new InvalidInputException('appointment_series.invalid_duration', [
                {field: 'durationMinutes', reason: 'Between 1 and 720.'},
            ]);
        }

        if (this.totalSessions < 1) {
            throw new InvalidInputException('appointment_series.empty');
        }
    }

    toJSON(): EntityJson<AppointmentSeries> {
        return {
            id: this.id.toJSON(),
            clinicId: this.clinicId.toJSON(),
            patientId: this.patientId.toJSON(),
            attendedByMemberId: this.attendedByMemberId.toJSON(),
            createdByMemberId: this.createdByMemberId.toJSON(),
            procedureId: this.procedureId,
            weekdays: this.weekdays,
            time: this.time,
            durationMinutes: this.durationMinutes,
            startDate: this.startDate,
            count: this.count,
            until: this.until,
            skipHolidays: this.skipHolidays,
            totalSessions: this.totalSessions,
            patientPackageId: this.patientPackageId?.toJSON() ?? null,
            patientSubscriptionId: this.patientSubscriptionId?.toJSON() ?? null,
            status: this.status,
            canceledAt: this.canceledAt?.toJSON() ?? null,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: this.deletedAt?.toJSON() ?? null,
        };
    }
}

export class AppointmentSeriesId extends EntityId<'AppointmentSeriesId'> {
    static from(value: string): AppointmentSeriesId {
        return new AppointmentSeriesId(value);
    }

    static generate(): AppointmentSeriesId {
        return new AppointmentSeriesId();
    }
}
