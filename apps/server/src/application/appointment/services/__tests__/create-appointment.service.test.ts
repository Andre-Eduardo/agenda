import {mock} from 'jest-mock-extended';
import {AppointmentFollowUpService} from '@application/appointment/services/appointment-follow-up.service';
import {AppointmentScheduleService} from '@application/appointment/services/appointment-schedule.service';
import {CreateAppointmentService} from '@application/appointment/services/create-appointment.service';
import {ResolveScheduledProcedureService} from '@application/appointment/services/resolve-scheduled-procedure.service';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {HolidayCalendarService} from '@application/holiday/services/holiday-calendar.service';
import {AgendaAccessChecker} from '@application/professional-agenda-access/services';
import type {Actor} from '@domain/@shared/actor';
import {AccessDeniedException, AccessDeniedReason} from '@domain/@shared/exceptions';
import {AtomicExecutor} from '@domain/@shared/repository';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import {type Appointment, AppointmentType} from '@domain/appointment/entities';
import {Authorizer} from '@domain/auth/authorizer';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMember} from '@domain/clinic-member/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {HolidaySource} from '@domain/holiday/national-holidays';
import type {Patient} from '@domain/patient/entities';
import {PatientId} from '@domain/patient/entities';
import {PatientRepository} from '@domain/patient/patient.repository';
import {ProcedureRepository} from '@domain/procedure/procedure.repository';
import {MemberBlockRepository} from '@domain/professional/member-block.repository';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import {WorkingHoursRepository} from '@domain/professional/working-hours.repository';
import {RecordId} from '@domain/record/entities';
import {RoomRepository} from '@domain/room/room.repository';

describe('CreateAppointmentService', () => {
    const clinicId = ClinicId.generate();
    const attendedByMemberId = ClinicMemberId.generate();
    const actor = {
        userId: null,
        clinicId,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    } as unknown as Actor;

    const attendedBy = {clinicId, isActive: true} as unknown as ClinicMember;
    const patient = {} as unknown as Patient;

    let appointmentRepository: ReturnType<typeof mock<AppointmentRepository>>;
    let clinicMemberRepository: ReturnType<typeof mock<ClinicMemberRepository>>;
    let clinicRepository: ReturnType<typeof mock<ClinicRepository>>;
    let patientRepository: ReturnType<typeof mock<PatientRepository>>;
    let professionalRepository: ReturnType<typeof mock<ProfessionalRepository>>;
    let roomRepository: ReturnType<typeof mock<RoomRepository>>;
    let workingHoursRepository: ReturnType<typeof mock<WorkingHoursRepository>>;
    let memberBlockRepository: ReturnType<typeof mock<MemberBlockRepository>>;
    let agendaAccessChecker: ReturnType<typeof mock<AgendaAccessChecker>>;
    let eventDispatcher: ReturnType<typeof mock<EventDispatcher>>;
    let atomicExecutor: ReturnType<typeof mock<AtomicExecutor>>;
    let service: CreateAppointmentService;
    let followUps: ReturnType<typeof mock<AppointmentFollowUpService>>;

    const payload = {
        patientId: PatientId.generate(),
        attendedByMemberId,
        startAt: new Date('2020-01-01T09:00:00.000Z'),
        endAt: new Date('2020-01-01T10:00:00.000Z'),
        type: 'FIRST_VISIT' as AppointmentType,
        note: null,
        retroactive: true,
        confirmOutsideAvailability: false,
    };

    let holidayCalendar: ReturnType<typeof mock<HolidayCalendarService>>;

    beforeEach(() => {
        holidayCalendar = mock<HolidayCalendarService>();
        holidayCalendar.findBlockingOn.mockResolvedValue(null);
        appointmentRepository = mock<AppointmentRepository>();
        clinicMemberRepository = mock<ClinicMemberRepository>();
        clinicRepository = mock<ClinicRepository>();
        patientRepository = mock<PatientRepository>();
        professionalRepository = mock<ProfessionalRepository>();
        roomRepository = mock<RoomRepository>();
        workingHoursRepository = mock<WorkingHoursRepository>();
        memberBlockRepository = mock<MemberBlockRepository>();
        agendaAccessChecker = mock<AgendaAccessChecker>();
        eventDispatcher = mock<EventDispatcher>();
        followUps = mock<AppointmentFollowUpService>();
        atomicExecutor = mock<AtomicExecutor>();
        atomicExecutor.runAtomically.mockImplementation((callback) => callback());

        clinicMemberRepository.findById.mockResolvedValue(attendedBy);
        patientRepository.findById.mockResolvedValue(patient);
        clinicRepository.findById.mockResolvedValue(null);
        workingHoursRepository.findByMemberAndDay.mockResolvedValue([]);
        memberBlockRepository.findOverlapping.mockResolvedValue([]);
        appointmentRepository.findConflicts.mockResolvedValue([]);
        appointmentRepository.findPatientConflicts.mockResolvedValue([]);
        agendaAccessChecker.assertCanManage.mockResolvedValue(undefined);

        const procedures = mock<ProcedureRepository>();

        procedures.findCapacities.mockResolvedValue(new Map());

        service = new CreateAppointmentService(
            appointmentRepository,
            mock<PatientAccessChecker>(),
            clinicMemberRepository,
            clinicRepository,
            patientRepository,
            professionalRepository,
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
            followUps,
            holidayCalendar
        );
        (service as unknown as {atomicExecutor: AtomicExecutor}).atomicExecutor = atomicExecutor;
    });

    it('checks agenda access for the attended member before creating the appointment', async () => {
        await service.execute({actor, payload});

        expect(agendaAccessChecker.assertCanManage).toHaveBeenCalledWith(actor, attendedByMemberId);
        expect(appointmentRepository.save).toHaveBeenCalledTimes(1);
    });

    it('checks the source evolution and persists its link when scheduling a return', async () => {
        const recordId = RecordId.generate();
        const now = Date.now();
        const followUp = {
            ...payload,
            startAt: new Date(now + 60 * 60_000),
            endAt: new Date(now + 120 * 60_000),
            type: AppointmentType.RETURN,
            followUpFromRecordId: recordId,
        };

        await service.execute({actor, payload: followUp});

        expect(followUps.assertSourceMatches).toHaveBeenCalledWith(actor, recordId, followUp);
        expect(appointmentRepository.save).toHaveBeenCalledWith(
            expect.objectContaining({followUpFromRecordId: recordId, type: AppointmentType.RETURN})
        );
    });

    it('asks for confirmation before booking on a holiday', async () => {
        holidayCalendar.findBlockingOn.mockResolvedValue({
            date: '2020-01-01',
            name: 'Confraternização Universal',
            source: HolidaySource.NATIONAL,
            blocksAgenda: true,
        });

        await expect(service.execute({actor, payload})).rejects.toThrow('appointment.holiday');
        await service.execute({actor, payload: {...payload, confirmOutsideAvailability: true}});

        expect(appointmentRepository.save).toHaveBeenCalledTimes(1);
    });

    it('rejects an overlapping appointment even when availability was explicitly confirmed', async () => {
        appointmentRepository.findConflicts.mockResolvedValue([mock<Appointment>()]);

        await expect(service.execute({actor, payload: {...payload, confirmOutsideAvailability: true}})).rejects.toThrow(
            'appointment.member_conflict'
        );

        expect(appointmentRepository.save).not.toHaveBeenCalled();
    });

    it('propagates AccessDeniedException and does not create the appointment', async () => {
        agendaAccessChecker.assertCanManage.mockRejectedValue(
            new AccessDeniedException('denied', AccessDeniedReason.INSUFFICIENT_PERMISSIONS)
        );

        await expect(service.execute({actor, payload})).rejects.toThrow(AccessDeniedException);

        expect(appointmentRepository.save).not.toHaveBeenCalled();
    });
});
