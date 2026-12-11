import {mock} from 'jest-mock-extended';
import {AppointmentScheduleService} from '@application/appointment/services/appointment-schedule.service';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {UpdateAppointmentService} from '@application/appointment/services/update-appointment.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {HolidayCalendarService} from '@application/holiday/services/holiday-calendar.service';
import {AgendaAccessChecker} from '@application/professional-agenda-access/services';
import type {Actor} from '@domain/@shared/actor';
import {AtomicExecutor} from '@domain/@shared/repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {Appointment, AppointmentId, AppointmentStatus, AppointmentType} from '@domain/appointment/entities';
import {Authorizer} from '@domain/auth/authorizer';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {PatientId} from '@domain/patient/entities';
import {ProcedureColor, ProcedureId, ProcedureModality} from '@domain/procedure/procedure.entity';
import {ProcedureRepository} from '@domain/procedure/procedure.repository';
import {MemberBlockRepository} from '@domain/professional/member-block.repository';
import {WorkingHoursRepository} from '@domain/professional/working-hours.repository';
import {RoomRepository} from '@domain/room/room.repository';

describe('UpdateAppointmentService', () => {
    const clinicId = ClinicId.generate();
    const currentProfessionalId = ClinicMemberId.generate();
    const targetProfessionalId = ClinicMemberId.generate();
    const actor = {
        userId: null,
        clinicId,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    } as unknown as Actor;

    let appointmentRepository: ReturnType<typeof mock<AppointmentRepository>>;
    let clinicMemberRepository: ReturnType<typeof mock<ClinicMemberRepository>>;
    let clinicRepository: ReturnType<typeof mock<ClinicRepository>>;
    let roomRepository: ReturnType<typeof mock<RoomRepository>>;
    let workingHoursRepository: ReturnType<typeof mock<WorkingHoursRepository>>;
    let memberBlockRepository: ReturnType<typeof mock<MemberBlockRepository>>;
    let agendaAccessChecker: ReturnType<typeof mock<AgendaAccessChecker>>;
    let eventDispatcher: ReturnType<typeof mock<EventDispatcher>>;
    let atomicExecutor: ReturnType<typeof mock<AtomicExecutor>>;
    let procedures: ReturnType<typeof mock<ProcedureRepository>>;
    let service: UpdateAppointmentService;
    let appointment: Appointment;

    let holidayCalendar: ReturnType<typeof mock<HolidayCalendarService>>;

    beforeEach(() => {
        holidayCalendar = mock<HolidayCalendarService>();
        holidayCalendar.findBlockingOn.mockResolvedValue(null);
        appointmentRepository = mock<AppointmentRepository>();
        clinicMemberRepository = mock<ClinicMemberRepository>();
        clinicRepository = mock<ClinicRepository>();
        roomRepository = mock<RoomRepository>();
        workingHoursRepository = mock<WorkingHoursRepository>();
        memberBlockRepository = mock<MemberBlockRepository>();
        agendaAccessChecker = mock<AgendaAccessChecker>();
        eventDispatcher = mock<EventDispatcher>();
        atomicExecutor = mock<AtomicExecutor>();
        atomicExecutor.runAtomically.mockImplementation((callback) => callback());

        appointment = Appointment.create({
            clinicId,
            patientId: PatientId.generate(),
            attendedByMemberId: currentProfessionalId,
            createdByMemberId: actor.clinicMemberId,
            startAt: new Date('2030-01-01T09:00:00.000Z'),
            endAt: new Date('2030-01-01T10:00:00.000Z'),
            durationMinutes: 60,
            type: AppointmentType.RETURN,
            note: null,
            roomId: null,
        });
        appointmentRepository.findById.mockResolvedValue(appointment);
        clinicMemberRepository.findById.mockResolvedValue({clinicId} as never);
        clinicRepository.findById.mockResolvedValue(null);
        workingHoursRepository.findByMemberAndDay.mockResolvedValue([]);
        memberBlockRepository.findOverlapping.mockResolvedValue([]);
        appointmentRepository.findConflicts.mockResolvedValue([]);
        appointmentRepository.findPatientConflicts.mockResolvedValue([]);
        agendaAccessChecker.assertCanManage.mockResolvedValue(undefined);

        procedures = mock<ProcedureRepository>();

        procedures.findCapacities.mockResolvedValue(new Map());

        service = new UpdateAppointmentService(
            mock<PatientAccessChecker>(),
            appointmentRepository,
            clinicMemberRepository,
            clinicRepository,
            roomRepository,
            new AppointmentScheduleService(
                appointmentRepository,
                procedures,
                roomRepository,
                workingHoursRepository,
                memberBlockRepository
            ),
            agendaAccessChecker,
            new ResolveScheduledProcedureService(procedures, mock<Authorizer>()),
            eventDispatcher,
            holidayCalendar
        );
        (service as unknown as {atomicExecutor: AtomicExecutor}).atomicExecutor = atomicExecutor;
    });

    it('rejects a conflicting reschedule even when availability was explicitly confirmed', async () => {
        appointmentRepository.findConflicts.mockResolvedValue([mock<Appointment>()]);

        await expect(
            service.execute({
                actor,
                payload: {
                    id: appointment.id,
                    startAt: new Date('2030-01-01T11:00:00.000Z'),
                    endAt: new Date('2030-01-01T12:00:00.000Z'),
                    confirmOutsideAvailability: true,
                },
            })
        ).rejects.toThrow('appointment.member_conflict');

        expect(appointmentRepository.saveChanges).not.toHaveBeenCalled();
    });

    it('moves an appointment to a manageable professional after validating the target schedule', async () => {
        const result = await service.execute({
            actor,
            payload: {
                id: appointment.id,
                attendedByMemberId: targetProfessionalId,
                confirmOutsideAvailability: false,
            },
        });

        expect(agendaAccessChecker.assertCanManage).toHaveBeenCalledWith(actor, targetProfessionalId);
        expect(workingHoursRepository.findByMemberAndDay).toHaveBeenCalledWith(targetProfessionalId, 2);
        expect(appointmentRepository.lockMemberSchedule).toHaveBeenCalledTimes(2);
        expect(appointmentRepository.findConflicts).toHaveBeenCalledWith(
            targetProfessionalId,
            new Date('2030-01-01T09:00:00.000Z'),
            new Date('2030-01-01T10:00:00.000Z'),
            appointment.id
        );
        expect(result.attendedByMemberId).toBe(targetProfessionalId.toString());
        expect(appointmentRepository.saveChanges).toHaveBeenCalledTimes(1);
    });

    describe('moving a group', () => {
        const procedure = {
            id: ProcedureId.generate().toString(),
            name: 'Pilates',
            color: ProcedureColor.GREEN,
            priceInCents: 7500,
            modality: ProcedureModality.IN_PERSON,
        };
        const startAt = new Date('2030-01-01T09:30:00.000Z');

        function groupMove() {
            const first = new Appointment({...appointment, procedure, status: AppointmentStatus.CONFIRMED});
            const second = new Appointment({
                ...appointment,
                id: AppointmentId.generate(),
                patientId: PatientId.generate(),
                procedure,
            });
            const appointmentIds = [first.id, second.id];

            appointmentRepository.findById.mockResolvedValue(first);
            appointmentRepository.findConflicts.mockResolvedValueOnce([first, second]);
            procedures.findCapacities.mockResolvedValue(new Map([[procedure.id, 5]]));

            return {
                id: first.id,
                appointmentIds,
                sourceMemberId: first.attendedByMemberId,
                sourceStartAt: first.startAt,
                sourceEndAt: first.endAt,
                startAt,
                attendedByMemberId: targetProfessionalId,
                confirmOutsideAvailability: false,
            };
        }

        it('moves every member and preserves individual statuses', async () => {
            const payload = groupMove();

            await service.moveGroup({actor, payload});

            const endAt = new Date('2030-01-01T10:30:00.000Z');

            expect(appointmentRepository.findConflicts).toHaveBeenLastCalledWith(
                targetProfessionalId,
                startAt,
                endAt,
                payload.appointmentIds
            );
            const moved = appointmentRepository.saveChanges.mock.calls.map(([value]) => value);

            expect(moved.map((value) => value.id)).toEqual(payload.appointmentIds);
            expect(moved.map((value) => value.startAt)).toEqual([startAt, startAt]);
            expect(moved.map((value) => value.status)).toEqual([
                AppointmentStatus.CONFIRMED,
                AppointmentStatus.SCHEDULED,
            ]);
        });

        it('refuses a destination conflict before saving any member', async () => {
            const payload = groupMove();

            appointmentRepository.findPatientConflicts.mockResolvedValue([appointment]);

            await expect(service.moveGroup({actor, payload})).rejects.toThrow('appointment.patient_conflict');
            expect(appointmentRepository.saveChanges).not.toHaveBeenCalled();
            expect(eventDispatcher.dispatch).not.toHaveBeenCalled();
        });

        it('refuses to move when the displayed membership is out of date', async () => {
            const payload = groupMove();

            await expect(
                service.moveGroup({actor, payload: {...payload, appointmentIds: [payload.id]}})
            ).rejects.toThrow('appointment.schedule_changed');
            expect(appointmentRepository.saveChanges).not.toHaveBeenCalled();
        });
    });
});
