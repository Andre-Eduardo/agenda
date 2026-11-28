import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {AppointmentDto, NoShowAppointmentDto} from '@application/appointment/dtos';
import {AttendanceScope} from '@application/attendance/services/attendance-scope.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {EventDispatcher} from '@domain/event';
import {PatientId} from '@domain/patient/entities';

@Injectable()
export class MarkNoShowAppointmentService implements ApplicationService<NoShowAppointmentDto, AppointmentDto> {
    constructor(
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly appointmentRepository: AppointmentRepository,
        private readonly eventDispatcher: EventDispatcher,
        private readonly attendanceScope: AttendanceScope
    ) {}

    async execute({actor, payload: {id}}: Command<NoShowAppointmentDto>): Promise<AppointmentDto> {
        const appointment = await this.appointmentRepository.findById(id);

        if (appointment === null) {
            throw new ResourceNotFoundException('Appointment not found.', id.toString());
        }

        assertEntityBelongsToClinic(appointment.clinicId, actor.clinicId);

        if (!(await this.attendanceScope.canOperate(actor, appointment.attendedByMemberId))) {
            await this.patientAccessChecker.assertCanAccess(
                actor,
                PatientId.from(appointment.patientId.toString()),
                'appointment'
            );
        }

        const fromStatus = appointment.status;

        appointment.noShow();

        await this.appointmentRepository.saveStatusTransition(appointment, fromStatus, actor, null);

        this.eventDispatcher.dispatch(actor, appointment);

        return new AppointmentDto(appointment);
    }
}
