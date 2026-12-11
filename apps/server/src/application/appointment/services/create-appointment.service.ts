import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {AppointmentDto, CreateAppointmentDto} from '@application/appointment/dtos';
import {AppointmentFollowUpService} from '@application/appointment/services/appointment-follow-up.service';
import {AppointmentScheduleService} from '@application/appointment/services/appointment-schedule.service';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {HolidayCalendarService} from '@application/holiday/services/holiday-calendar.service';
import {AgendaAccessChecker} from '@application/professional-agenda-access/services';
import {InvalidInputException, PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {Appointment} from '@domain/appointment/entities';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {PatientRepository} from '@domain/patient/patient.repository';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {RoomId} from '@domain/room/entities';
import {RoomRepository} from '@domain/room/room.repository';

@Injectable()
export class CreateAppointmentService implements ApplicationService<CreateAppointmentDto, AppointmentDto> {
    constructor(
        private readonly appointmentRepository: AppointmentRepository,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly clinicRepository: ClinicRepository,
        private readonly patientRepository: PatientRepository,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly roomRepository: RoomRepository,
        private readonly schedule: AppointmentScheduleService,
        private readonly agendaAccessChecker: AgendaAccessChecker,
        private readonly scheduledProcedure: ResolveScheduledProcedureService,
        private readonly eventDispatcher: EventDispatcher,
        private readonly followUps: AppointmentFollowUpService,
        private readonly holidayCalendar: HolidayCalendarService
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<CreateAppointmentDto>): Promise<AppointmentDto> {
        const {patientId, attendedByMemberId, startAt, type, note, retroactive, confirmOutsideAvailability} = payload;

        // 1. Member who will attend must exist and belong to the actor's clinic.
        const attendedBy = await this.clinicMemberRepository.findById(attendedByMemberId);

        if (attendedBy === null) {
            throw new ResourceNotFoundException('clinic_member.not_found', attendedByMemberId.toString());
        }

        if (!attendedBy.clinicId.equals(actor.clinicId)) {
            throw new PreconditionException('Member does not belong to the current clinic.');
        }

        await this.agendaAccessChecker.assertCanManage(actor, attendedByMemberId);

        // 2. Patient must exist and belong to the same clinic (tenant boundary).
        const patient = await this.patientRepository.findById(patientId, actor.clinicId);

        if (patient === null) {
            throw new ResourceNotFoundException('patient.not_found', patientId.toString());
        }

        await this.patientAccessChecker.assertCanAccess(actor, patientId, 'appointment');

        if (payload.followUpFromRecordId !== undefined) {
            if (!attendedBy.isActive) {
                throw new InvalidInputException('appointment.follow_up_professional_mismatch');
            }

            await this.followUps.assertSourceMatches(actor, payload.followUpFromRecordId, payload);
        }

        const {endAt, procedure} = await this.scheduledProcedure.resolve(actor, payload);

        // 3. Time interval must be coherent.
        if (startAt >= endAt) {
            throw new InvalidInputException('endAt must be after startAt', [
                {field: 'endAt', reason: 'endAt must be after startAt'},
            ]);
        }

        // 4. Don't allow scheduling in the past unless explicitly marked retroactive.
        if ((!retroactive || payload.followUpFromRecordId !== undefined) && startAt < new Date()) {
            throw new InvalidInputException('startAt cannot be in the past', [
                {field: 'startAt', reason: 'startAt cannot be in the past'},
            ]);
        }

        const slot = {startAt, endAt};

        await this.schedule.assertAvailability(attendedByMemberId, slot, confirmOutsideAvailability);

        // Feriado nacional ou da clínica (F18) — advisory only, igual ao expediente.
        const holiday = await this.holidayCalendar.findBlockingOn(actor.clinicId, startAt);

        if (holiday !== null && !confirmOutsideAvailability) {
            throw new PreconditionException('appointment.holiday');
        }

        // No conflict with other active appointments for the same member. Hard block.
        // Acquire a transaction-scoped advisory lock first so two concurrent requests for the
        // same member can't both pass this check before either one saves (TOCTOU race).
        await this.appointmentRepository.lockMemberSchedule(attendedByMemberId);
        await this.schedule.assertMemberAndPatients(actor.clinicId, attendedByMemberId, {
            ...slot,
            procedure,
            patientIds: [patientId],
        });

        const roomId = await this.resolveRoom(actor.clinicId, attendedByMemberId, payload.roomId ?? null);

        await this.schedule.assertRooms(actor.clinicId, slot, [roomId]);

        // 9. Compute durationMinutes and persist.
        const durationMinutes = Math.round((endAt.getTime() - startAt.getTime()) / 60_000);

        const appointment = Appointment.create({
            clinicId: actor.clinicId,
            patientId,
            attendedByMemberId,
            createdByMemberId: actor.clinicMemberId,
            startAt,
            endAt,
            durationMinutes,
            procedure,
            type,
            note: note ?? null,
            roomId,
            followUpFromRecordId: payload.followUpFromRecordId,
        });

        await this.appointmentRepository.save(appointment);

        this.eventDispatcher.dispatch(actor, appointment);

        return new AppointmentDto(appointment);
    }

    private async resolveRoom(
        clinicId: ClinicId,
        attendedByMemberId: ClinicMemberId,
        requestedRoomId: RoomId | null
    ): Promise<RoomId | null> {
        const clinic = await this.clinicRepository.findById(clinicId);

        if (clinic === null || !clinic.roomManagementEnabled) {
            return null;
        }

        if (requestedRoomId !== null) {
            const room = await this.roomRepository.findById(requestedRoomId);

            if (room === null || !room.clinicId.equals(clinicId)) {
                throw new ResourceNotFoundException('room.not_found', requestedRoomId.toString());
            }

            return requestedRoomId;
        }

        const professional = await this.professionalRepository.findByClinicMemberId(attendedByMemberId);

        return professional?.defaultRoomId ?? null;
    }
}
