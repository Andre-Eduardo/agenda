import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {AppointmentDto, CompleteAppointmentDto} from '@application/appointment/dtos';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {ReceptionTaskGenerator} from '@application/reception-task/services/reception-task-generator.service';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {AtomicExecutor} from '@domain/@shared/repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {EventDispatcher} from '@domain/event';
import {PatientId} from '@domain/patient/entities';

@Injectable()
export class CompleteAppointmentService implements ApplicationService<CompleteAppointmentDto, AppointmentDto> {
    constructor(
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly appointmentRepository: AppointmentRepository,
        private readonly eventDispatcher: EventDispatcher,
        private readonly receptionTasks: ReceptionTaskGenerator,
        private readonly atomic: AtomicExecutor
    ) {}

    async execute({actor, payload: {id}}: Command<CompleteAppointmentDto>): Promise<AppointmentDto> {
        const appointment = await this.appointmentRepository.findById(id);

        if (appointment === null) {
            throw new ResourceNotFoundException('Appointment not found.', id.toString());
        }

        assertEntityBelongsToClinic(appointment.clinicId, actor.clinicId);
        await this.patientAccessChecker.assertCanAccess(
            actor,
            PatientId.from(appointment.patientId.toString()),
            'appointment'
        );

        const fromStatus = appointment.status;

        appointment.complete();

        // Conclusão pela agenda (sem desfecho): ainda gera a cobrança pendente para a recepção (F05).
        await this.atomic.runAtomically(async () => {
            await this.appointmentRepository.saveStatusTransition(appointment, fromStatus, actor, null);
            await this.receptionTasks.onCompleted(actor, appointment, null);
        });

        this.eventDispatcher.dispatch(actor, appointment);

        return new AppointmentDto(appointment);
    }
}
