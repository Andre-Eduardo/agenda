import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {AppointmentDto, MoveAppointmentGroupDto, UpdateAppointmentDto} from '@application/appointment/dtos';
import {AppointmentScheduleService} from '@application/appointment/services/appointment-schedule.service';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {HolidayCalendarService} from '@application/holiday/services/holiday-calendar.service';
import {AgendaAccessChecker} from '@application/professional-agenda-access/services';
import {InvalidInputException, PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {Appointment, AppointmentId, UpdateAppointment} from '@domain/appointment/entities';
import {matchesGroup} from '@domain/appointment/schedule-conflicts';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {RoomId} from '@domain/room/entities';
import {RoomRepository} from '@domain/room/room.repository';

@Injectable()
export class UpdateAppointmentService implements ApplicationService<UpdateAppointmentDto, AppointmentDto> {
    constructor(
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly appointmentRepository: AppointmentRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly clinicRepository: ClinicRepository,
        private readonly roomRepository: RoomRepository,
        private readonly schedule: AppointmentScheduleService,
        private readonly agendaAccessChecker: AgendaAccessChecker,
        private readonly scheduledProcedure: ResolveScheduledProcedureService,
        private readonly eventDispatcher: EventDispatcher,
        private readonly holidayCalendar: HolidayCalendarService
    ) {}

    @Transactional()
    async execute({actor, payload: {id, ...props}}: Command<UpdateAppointmentDto>): Promise<AppointmentDto> {
        const appointment = await this.getAppointment(actor.clinicId, id);

        await this.patientAccessChecker.assertCanAccess(actor, appointment.patientId, 'appointment');

        const modifiesProcedure =
            props.procedureId !== undefined ||
            props.procedureOverrides !== undefined ||
            (appointment.procedure !== null && (props.startAt !== undefined || props.endAt !== undefined));

        if (modifiesProcedure) {
            await this.agendaAccessChecker.assertCanManage(actor, appointment.attendedByMemberId);
        }

        const startAt = props.startAt ?? appointment.startAt;
        const {endAt, procedure} = await this.scheduledProcedure.resolve(actor, {...props, startAt}, appointment);
        const rescheduling =
            props.startAt !== undefined || props.endAt !== undefined || endAt.getTime() !== appointment.endAt.getTime();
        const changingProfessional = props.attendedByMemberId !== undefined;
        const changingProcedure = procedure?.id !== appointment.procedure?.id;
        const changingRoom = props.roomId !== undefined;

        const changeProps: UpdateAppointment = {
            type: props.type,
            note: props.note,
            procedure: procedure ?? undefined,
        };

        const attendedByMemberId = await this.resolveAttendedByMember(
            actor.clinicId,
            appointment.attendedByMemberId,
            props.attendedByMemberId
        );

        if (changingProfessional) {
            if (!modifiesProcedure || !attendedByMemberId.equals(appointment.attendedByMemberId)) {
                await this.agendaAccessChecker.assertCanManage(actor, attendedByMemberId);
            }

            changeProps.attendedByMemberId = attendedByMemberId;
        }

        if (rescheduling || changingProfessional) {
            if (startAt >= endAt) {
                throw new InvalidInputException('endAt must be after startAt', [
                    {field: 'endAt', reason: 'endAt must be after startAt'},
                ]);
            }

            await this.schedule.assertAvailability(
                attendedByMemberId,
                {startAt, endAt},
                props.confirmOutsideAvailability
            );

            // Feriado nacional ou da clínica (F18) — advisory only, igual ao expediente.
            const holiday = rescheduling ? await this.holidayCalendar.findBlockingOn(actor.clinicId, startAt) : null;

            if (holiday !== null && !props.confirmOutsideAvailability) {
                throw new PreconditionException('appointment.holiday');
            }

            changeProps.startAt = startAt;
            changeProps.endAt = endAt;
            changeProps.durationMinutes = Math.round((endAt.getTime() - startAt.getTime()) / 60_000);
        }

        if (rescheduling || changingProfessional || changingProcedure) {
            await this.lockMemberSchedules(appointment.attendedByMemberId, attendedByMemberId);
            await this.schedule.assertMemberAndPatients(actor.clinicId, attendedByMemberId, {
                startAt,
                endAt,
                procedure,
                patientIds: [appointment.patientId],
                exclude: id,
            });
        }

        if (rescheduling || changingRoom) {
            const requestedRoomId = changingRoom ? (props.roomId ?? null) : appointment.roomId;

            const roomId = await this.resolveRoom(actor.clinicId, requestedRoomId);

            await this.schedule.assertRooms(actor.clinicId, {startAt, endAt}, [roomId], id);

            changeProps.roomId = roomId;
        }

        await this.saveChanges(appointment, changeProps);

        this.eventDispatcher.dispatch(actor, appointment);

        return new AppointmentDto(appointment);
    }

    @Transactional()
    async moveGroup({actor, payload}: Command<MoveAppointmentGroupDto & {id: AppointmentId}>): Promise<void> {
        const {id, appointmentIds, sourceMemberId, sourceStartAt, sourceEndAt, startAt, confirmOutsideAvailability} =
            payload;
        const anchor = await this.getAppointment(actor.clinicId, id);
        const source = {startAt: sourceStartAt, endAt: sourceEndAt, procedure: anchor.procedure};

        if (!sourceMemberId.equals(anchor.attendedByMemberId) || !matchesGroup(source, anchor)) {
            throw new PreconditionException('appointment.schedule_changed');
        }

        const targetMemberId = await this.resolveAttendedByMember(
            actor.clinicId,
            sourceMemberId,
            payload.attendedByMemberId
        );

        await this.agendaAccessChecker.assertCanManage(actor, sourceMemberId);

        if (!sourceMemberId.equals(targetMemberId)) {
            await this.agendaAccessChecker.assertCanManage(actor, targetMemberId);
        }

        await this.lockMemberSchedules(sourceMemberId, targetMemberId);

        const overlaps = await this.appointmentRepository.findConflicts(sourceMemberId, sourceStartAt, sourceEndAt);
        const group = overlaps.filter((appointment) => matchesGroup(source, appointment));
        const expectedIds = new Set(appointmentIds.map((appointmentId) => appointmentId.toString()));

        if (
            !expectedIds.has(id.toString()) ||
            group.length !== expectedIds.size ||
            group.some((appointment) => !expectedIds.has(appointment.id.toString()))
        ) {
            throw new PreconditionException('appointment.schedule_changed');
        }

        for (const appointment of group) {
            await this.patientAccessChecker.assertCanAccess(actor, appointment.patientId, 'appointment');
        }

        const endAt = new Date(startAt.getTime() + sourceEndAt.getTime() - sourceStartAt.getTime());
        const slot = {startAt, endAt};

        await this.schedule.assertAvailability(targetMemberId, slot, confirmOutsideAvailability);

        const holiday = await this.holidayCalendar.findBlockingOn(actor.clinicId, startAt);

        if (holiday !== null && !confirmOutsideAvailability) {
            throw new PreconditionException('appointment.holiday');
        }

        await this.schedule.assertMemberAndPatients(actor.clinicId, targetMemberId, {
            ...slot,
            procedure: anchor.procedure,
            patientIds: group.map((appointment) => appointment.patientId),
            exclude: appointmentIds,
        });
        const roomIds = group.map((appointment) => appointment.roomId);

        if (roomIds.some((roomId) => roomId !== null)) {
            const clinic = await this.clinicRepository.findById(actor.clinicId);

            if (clinic?.roomManagementEnabled) {
                await this.schedule.assertRooms(actor.clinicId, slot, roomIds, appointmentIds);
            }
        }

        for (const appointment of group) {
            await this.saveChanges(appointment, {...slot, attendedByMemberId: targetMemberId});
        }

        for (const appointment of group) {
            this.eventDispatcher.dispatch(actor, appointment);
        }
    }

    private async getAppointment(clinicId: ClinicId, id: AppointmentId): Promise<Appointment> {
        const appointment = await this.appointmentRepository.findById(id);

        if (appointment === null) {
            throw new ResourceNotFoundException('Appointment not found.', id.toString());
        }

        assertEntityBelongsToClinic(appointment.clinicId, clinicId);

        return appointment;
    }

    private async saveChanges(appointment: Appointment, changes: UpdateAppointment): Promise<void> {
        const previous = new Appointment(appointment);

        appointment.change(changes);
        await this.appointmentRepository.saveChanges(appointment, previous);
    }

    private async lockMemberSchedules(source: ClinicMemberId, target: ClinicMemberId): Promise<void> {
        // Always lock members before patients and rooms, and in stable order when changing members.
        const members = source.equals(target)
            ? [source]
            : [source, target].toSorted((a, b) => a.toString().localeCompare(b.toString()));

        for (const member of members) {
            await this.appointmentRepository.lockMemberSchedule(member);
        }
    }

    private async resolveAttendedByMember(
        clinicId: ClinicId,
        currentMemberId: ClinicMemberId,
        requestedMemberId: ClinicMemberId | undefined
    ): Promise<ClinicMemberId> {
        if (requestedMemberId === undefined) {
            return currentMemberId;
        }

        const member = await this.clinicMemberRepository.findById(requestedMemberId);

        if (member === null) {
            throw new ResourceNotFoundException('clinic_member.not_found', requestedMemberId.toString());
        }

        if (!member.clinicId.equals(clinicId)) {
            throw new PreconditionException('Member does not belong to the current clinic.');
        }

        return requestedMemberId;
    }

    private async resolveRoom(clinicId: ClinicId, requestedRoomId: RoomId | null): Promise<RoomId | null> {
        const clinic = await this.clinicRepository.findById(clinicId);

        if (clinic === null || !clinic.roomManagementEnabled) {
            return null;
        }

        if (requestedRoomId === null) {
            return null;
        }

        const room = await this.roomRepository.findById(requestedRoomId);

        if (room === null || !room.clinicId.equals(clinicId)) {
            throw new ResourceNotFoundException('room.not_found', requestedRoomId.toString());
        }

        return requestedRoomId;
    }
}
