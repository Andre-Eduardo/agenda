import {Inject, Injectable} from '@nestjs/common';
import type {ApplicationService, Command} from '@application/@shared/application.service';
import {
    AppointmentListItemDto,
    OperationalAppointmentDto,
    PaginatedAppointmentsDto,
    PaginatedOperationalAppointmentsDto,
    SearchAppointmentsDto,
    SearchOperationalAppointmentsDto,
} from '@application/appointment/dtos';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {AppointmentPaymentRepository} from '@domain/appointment-payment/appointment-payment.repository';
import {projectAppointmentRevenue, type RevenuePayment} from '@domain/appointment-payment/appointment-revenue';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {AppointmentPaymentPermission} from '@domain/auth';
import {Authorizer} from '@domain/auth/authorizer';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {PatientRepository} from '@domain/patient/patient.repository';
import {ProcedureId} from '@domain/procedure/procedure.entity';
import {ProcedureRepository} from '@domain/procedure/procedure.repository';

@Injectable()
export class SearchAppointmentsService implements ApplicationService<SearchAppointmentsDto, PaginatedAppointmentsDto> {
    constructor(
        private readonly appointmentRepository: AppointmentRepository,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly appointmentPaymentRepository: AppointmentPaymentRepository,
        private readonly authorizer: Authorizer,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly attendanceScope: AttendanceScope,
        private readonly patientRepository: PatientRepository,
        @Inject(ProcedureRepository) private readonly procedures: ProcedureRepository
    ) {}

    async execute({actor, payload}: Command<SearchAppointmentsDto>): Promise<PaginatedAppointmentsDto> {
        const result = await this.findVisibleAppointments({actor, payload});

        if (result.data.length === 0) return {data: [], totalCount: result.totalCount};

        const canViewPayment = await this.authorizer.validate(
            actor.clinicMemberId,
            actor.userId,
            AppointmentPaymentPermission.VIEW
        );
        const attendees = new Map(
            result.data.map(({attendedByMemberId}) => [attendedByMemberId.toString(), attendedByMemberId])
        );
        const procedureIds = [...new Set(result.data.flatMap(({procedure}) => (procedure ? [procedure.id] : [])))];
        const [payments, attendeeNames, patientNames, capacities] = await Promise.all([
            canViewPayment
                ? this.appointmentPaymentRepository.findRevenuePayments(
                      actor.clinicId,
                      result.data.map((appointment) => appointment.id)
                  )
                : new Map<string, RevenuePayment>(),
            this.clinicMemberRepository.findDisplayNamesByIds(actor.clinicId, [...attendees.values()]),
            this.patientRepository.findNamesByIds(actor.clinicId, [
                ...new Map(result.data.map(({patientId}) => [patientId.toString(), patientId])).values(),
            ]),
            procedureIds.length > 0
                ? this.procedures.findCapacities(
                      actor.clinicId,
                      procedureIds.map((procedureId) => ProcedureId.from(procedureId))
                  )
                : new Map<string, number>(),
        ]);

        return {
            data: result.data.map((appointment) => {
                const revenue = canViewPayment
                    ? projectAppointmentRevenue(
                          appointment.status,
                          appointment.procedure?.priceInCents ?? null,
                          payments.get(appointment.id.toString()) ?? null
                      )
                    : null;

                return new AppointmentListItemDto(
                    appointment,
                    revenue,
                    attendeeNames.get(appointment.attendedByMemberId.toString()) ?? null,
                    patientNames.get(appointment.patientId.toString()) ?? null,
                    appointment.procedure ? capacities.get(appointment.procedure.id) : undefined
                );
            }),
            totalCount: result.totalCount,
        };
    }

    async searchOperational(
        command: Command<SearchOperationalAppointmentsDto>
    ): Promise<PaginatedOperationalAppointmentsDto> {
        const {data, totalCount} = await this.findVisibleAppointments(command);

        return {
            data: data.map((appointment) => new OperationalAppointmentDto(appointment)),
            totalCount,
        };
    }

    private async findVisibleAppointments({actor, payload}: Command<SearchAppointmentsDto>) {
        const {term, sort, dateFrom, dateTo, ...pagination} = payload;
        const patientIds = await this.patientAccessChecker.patientIdsForAction(actor, 'appointment');
        // A recepção e o profissional também veem as consultas das agendas que operam.
        const agendas = patientIds === null ? null : await this.attendanceScope.operableAgendas(actor);

        if (agendas === null && patientIds !== null) {
            // Todas as agendas: sem filtro de paciente.
            return this.appointmentRepository.search(
                {...pagination, sort: sort ?? undefined},
                {clinicId: actor.clinicId, term: term ?? undefined, dateFrom, dateTo}
            );
        }

        if (patientIds !== null && patientIds.length === 0 && (agendas ?? []).length === 0) {
            return {data: [], totalCount: 0};
        }

        return this.appointmentRepository.search(
            {...pagination, sort: sort ?? undefined},
            {
                clinicId: actor.clinicId,
                patientIds: patientIds ?? undefined,
                orAttendedByMemberIds: agendas !== null && agendas.length > 0 ? agendas : undefined,
                term: term ?? undefined,
                dateFrom,
                dateTo,
            }
        );
    }
}
