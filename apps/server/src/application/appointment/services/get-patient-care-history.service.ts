import {Injectable} from '@nestjs/common';
import type {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {
    type GetPatientCareHistoryDto,
    PatientCareHistoryAppointmentDto,
    PatientCareHistoryDto,
    PatientCareHistoryProfessionalDto,
} from '@application/appointment/dtos';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {AppointmentSeriesRepository} from '@domain/appointment-series/appointment-series.repository';
import {AppointmentSeriesId} from '@domain/appointment-series/entities';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {type Appointment, AppointmentStatus} from '@domain/appointment/entities';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {PatientRepository} from '@domain/patient/patient.repository';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {RecordRepository} from '@domain/record/record.repository';

/** Teto de consultas devolvidas; o total real vem em `totalCount`. */
export const PATIENT_CARE_HISTORY_LIMIT = 500;

const MISSED: ReadonlySet<AppointmentStatus> = new Set([AppointmentStatus.NO_SHOW, AppointmentStatus.LEFT]);
const UPCOMING: ReadonlySet<AppointmentStatus> = new Set([AppointmentStatus.SCHEDULED, AppointmentStatus.CONFIRMED]);

/**
 * Histórico de atendimentos do paciente na clínica, agrupado por profissional (cada profissional
 * é um acompanhamento: o mesmo paciente pode tratar com psicologia, fisioterapia e medicina).
 *
 * Mostra data, profissional, procedimento, situação e posição na série. Quem tem acesso ao
 * prontuário também vê quantas evoluções cada consulta tem; o conteúdo segue a regra das
 * evoluções (só o autor lê).
 */
@Injectable()
export class GetPatientCareHistoryService implements ApplicationService<
    GetPatientCareHistoryDto,
    PatientCareHistoryDto
> {
    constructor(
        private readonly patientRepository: PatientRepository,
        private readonly appointmentRepository: AppointmentRepository,
        private readonly appointmentSeriesRepository: AppointmentSeriesRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly recordRepository: RecordRepository,
        private readonly patientAccessChecker: PatientAccessChecker
    ) {}

    async execute({actor, payload}: Command<GetPatientCareHistoryDto>): Promise<PatientCareHistoryDto> {
        const patient = await this.patientRepository.findById(payload.patientId);

        if (patient === null) throw new ResourceNotFoundException('Patient not found.', payload.patientId.toString());

        assertEntityBelongsToClinic(patient.clinicId, actor.clinicId);
        await this.patientAccessChecker.assertCanAccess(actor, patient.id, 'appointment');

        const {data: appointments, totalCount} = await this.appointmentRepository.search(
            {limit: PATIENT_CARE_HISTORY_LIMIT, sort: [{key: 'startAt', direction: 'desc'}]},
            {clinicId: actor.clinicId, patientId: patient.id}
        );

        const memberIds = new Map<string, ClinicMemberId>(
            appointments.map(({attendedByMemberId}) => [attendedByMemberId.toString(), attendedByMemberId])
        );
        const clinical = await this.patientAccessChecker.clinicalAccessForPatient(actor, patient.id);
        const [names, recordCounts, seriesTotals, professionals] = await Promise.all([
            this.clinicMemberRepository.findDisplayNamesByIds(actor.clinicId, [...memberIds.values()]),
            clinical.canRead
                ? this.recordRepository.countByAppointmentIds(
                      actor.clinicId,
                      appointments.map(({id}) => id)
                  )
                : null,
            this.seriesTotals(actor.clinicId, appointments),
            this.professionalsOf([...memberIds.values()]),
        ]);

        const items = appointments.map(
            (appointment) =>
                new PatientCareHistoryAppointmentDto(appointment, {
                    attendedByName: names.get(appointment.attendedByMemberId.toString()) ?? null,
                    seriesTotal: appointment.seriesId
                        ? (seriesTotals.get(appointment.seriesId.toString()) ?? null)
                        : null,
                    recordCount: recordCounts === null ? null : (recordCounts.get(appointment.id.toString()) ?? 0),
                })
        );

        const now = new Date();
        const groups = [...memberIds.keys()].map((memberId) => {
            const mine = appointments.filter((appointment) => appointment.attendedByMemberId.toString() === memberId);
            const held = mine
                .filter((appointment) => appointment.status === AppointmentStatus.COMPLETED)
                .map((appointment) => appointment.startAt.getTime());
            const upcoming = mine
                .filter((appointment) => UPCOMING.has(appointment.status) && appointment.startAt >= now)
                .map((appointment) => appointment.startAt.getTime());
            const professional = professionals.get(memberId) ?? null;

            return new PatientCareHistoryProfessionalDto({
                memberId,
                name: names.get(memberId) ?? null,
                professionKind: professional?.professionKind ?? null,
                specialty: professional?.specialty ?? null,
                totalCount: mine.length,
                completedCount: held.length,
                missedCount: mine.filter((appointment) => MISSED.has(appointment.status)).length,
                canceledCount: mine.filter((appointment) => appointment.status === AppointmentStatus.CANCELLED).length,
                upcomingCount: upcoming.length,
                firstAt: held.length > 0 ? new Date(Math.min(...held)).toISOString() : null,
                lastAt: held.length > 0 ? new Date(Math.max(...held)).toISOString() : null,
                nextAt: upcoming.length > 0 ? new Date(Math.min(...upcoming)).toISOString() : null,
            });
        });

        // Acompanhamentos com próxima consulta primeiro; depois o atendido mais recentemente.
        groups.sort(
            (a, b) =>
                Number(b.nextAt !== null) - Number(a.nextAt !== null) ||
                (b.lastAt ?? b.nextAt ?? '').localeCompare(a.lastAt ?? a.nextAt ?? '')
        );

        return new PatientCareHistoryDto(groups, items, totalCount);
    }

    private async seriesTotals(
        clinicId: Appointment['clinicId'],
        appointments: Appointment[]
    ): Promise<Map<string, number>> {
        const ids = [...new Set(appointments.flatMap(({seriesId}) => (seriesId ? [seriesId.toString()] : [])))];
        const totals = new Map<string, number>();

        for (const id of ids) {
            const series = await this.appointmentSeriesRepository.findById(clinicId, AppointmentSeriesId.from(id));

            if (series !== null) totals.set(id, series.totalSessions);
        }

        return totals;
    }

    private async professionalsOf(memberIds: ClinicMemberId[]) {
        const result = new Map<
            string,
            {professionKind: PatientCareHistoryProfessionalDto['professionKind']; specialty: string | null}
        >();

        for (const memberId of memberIds) {
            const professional = await this.professionalRepository.findByClinicMemberId(memberId);

            if (professional !== null) {
                result.set(memberId.toString(), {
                    professionKind: professional.professionKind,
                    specialty: professional.specialty,
                });
            }
        }

        return result;
    }
}
