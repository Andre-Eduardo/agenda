import {Inject, Injectable} from '@nestjs/common';
import {PreconditionException} from '@domain/@shared/exceptions';
import {toZonedParts} from '@domain/@shared/utils';
import {AppointmentRepository} from '@domain/appointment/appointment.repository';
import type {AppointmentId} from '@domain/appointment/entities';
import {exceedsRoomCapacity, findMemberConflict} from '@domain/appointment/schedule-conflicts';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';
import {ProcedureId} from '@domain/procedure/procedure.entity';
import {ProcedureRepository} from '@domain/procedure/procedure.repository';
import {MemberBlockRepository} from '@domain/professional/member-block.repository';
import {WorkingHoursRepository} from '@domain/professional/working-hours.repository';
import type {RoomId} from '@domain/room/entities';
import {RoomRepository} from '@domain/room/room.repository';

type Slot = {startAt: Date; endAt: Date};
type Booking = Slot & {
    procedure: {id: string} | null;
    patientIds: PatientId[];
    exclude?: AppointmentId | AppointmentId[];
};

@Injectable()
export class AppointmentScheduleService {
    constructor(
        private readonly appointments: AppointmentRepository,
        @Inject(ProcedureRepository) private readonly procedures: ProcedureRepository,
        private readonly rooms: RoomRepository,
        private readonly workingHours: WorkingHoursRepository,
        private readonly memberBlocks: MemberBlockRepository
    ) {}

    async assertAvailability(memberId: ClinicMemberId, {startAt, endAt}: Slot, confirmed: boolean): Promise<void> {
        if (confirmed) return;

        const {dayOfWeek} = toZonedParts(startAt);
        const hours = await this.workingHours.findByMemberAndDay(memberId, dayOfWeek);

        if (hours.length > 0 && !hours.some((item) => item.coversInterval(startAt, endAt))) {
            throw new PreconditionException('appointment.outside_working_hours');
        }

        const blocks = await this.memberBlocks.findOverlapping(memberId, startAt, endAt);

        if (blocks.length > 0) {
            throw new PreconditionException('appointment.member_block');
        }
    }

    // The caller must lock the member schedules before validating any bookings.
    async assertMemberAndPatients(clinicId: ClinicId, memberId: ClinicMemberId, booking: Booking): Promise<void> {
        const {startAt, endAt, exclude, patientIds, procedure} = booking;
        const overlaps = await this.appointments.findConflicts(memberId, startAt, endAt, exclude);
        const capacities = procedure
            ? await this.procedures.findCapacities(clinicId, [ProcedureId.from(procedure.id)])
            : null;
        const conflict = findMemberConflict(booking, overlaps, capacities?.get(procedure?.id ?? '') ?? 1);

        if (conflict && conflict !== 'appointment.group_full') {
            throw new PreconditionException(conflict);
        }

        for (const patientId of patientIds.toSorted((a, b) => a.toString().localeCompare(b.toString()))) {
            await this.appointments.lockPatientSchedule(patientId);
        }

        const patientConflicts = await this.appointments.findPatientConflicts(
            clinicId,
            patientIds,
            startAt,
            endAt,
            exclude
        );

        if (patientConflicts.length > 0) {
            throw new PreconditionException('appointment.patient_conflict');
        }

        if (conflict) {
            throw new PreconditionException(conflict);
        }
    }

    async assertRooms(
        clinicId: ClinicId,
        {startAt, endAt}: Slot,
        roomIds: ReadonlyArray<RoomId | null>,
        exclude?: AppointmentId | AppointmentId[]
    ): Promise<void> {
        const occupancy = new Map<string, {id: RoomId; patients: number}>();

        for (const id of roomIds) {
            if (id === null) continue;

            const key = id.toString();
            const patients = (occupancy.get(key)?.patients ?? 0) + 1;

            occupancy.set(key, {id, patients});
        }

        const rooms = [...occupancy.values()].toSorted((a, b) => a.id.toString().localeCompare(b.id.toString()));

        for (const {id, patients} of rooms) {
            await this.appointments.lockRoomSchedule(id);

            const room = await this.rooms.findById(id);
            const capacity = room?.clinicId.equals(clinicId) ? room.capacity : 1;
            const overlaps = await this.appointments.findRoomConflicts(id, startAt, endAt, exclude);

            if (exceedsRoomCapacity({startAt, endAt}, patients, overlaps, capacity)) {
                throw new PreconditionException('appointment.room_conflict');
            }
        }
    }
}
