import {PaginatedList, Pagination} from '@domain/@shared/repository';
import type {AppointmentId} from '@domain/appointment/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {PatientId} from '@domain/patient/entities';
import type {ProfessionalId} from '@domain/professional/entities';
import type {
    Record,
    RecordId,
    AttendanceType,
    ClinicalStatusTag,
    RecordConfidentiality,
    RecordSource,
} from '@domain/record/entities';

export type RecordSearchFilter = {
    ids?: RecordId[];
    patientIds?: PatientId[];
    accessPatientIds?: PatientId[];
    allowedRecordIds?: RecordId[];
    deniedRecordIds?: RecordId[];
    term?: string;
    clinicId?: ClinicId;
    patientId?: PatientId;
    createdByMemberId?: ClinicMemberId;
    /** Registros do autor (`memberId`) ou sigilosos liberados a ele pelo autor (`recordIds`). */
    readableBy?: {memberId: ClinicMemberId | null; recordIds: RecordId[]};
    /** Contexto de IA e exportações: só registros com este sigilo. */
    confidentiality?: RecordConfidentiality;
    responsibleProfessionalId?: ProfessionalId;
    appointmentId?: AppointmentId;
    attendanceType?: AttendanceType;
    clinicalStatus?: ClinicalStatusTag;
    dateStart?: Date;
    dateEnd?: Date;
    source?: RecordSource;
};

export type RecordSortOptions = ['createdAt', 'updatedAt', 'eventDate'];

export interface RecordRepository {
    findById(id: RecordId): Promise<Record | null>;

    /** Hold the record row until the surrounding write transaction finishes. */
    lockForChange(id: RecordId, clinicId: ClinicId): Promise<void>;

    delete(id: RecordId): Promise<void>;

    search(pagination: Pagination<RecordSortOptions>, filter?: RecordSearchFilter): Promise<PaginatedList<Record>>;

    save(record: Record): Promise<void>;
}

export abstract class RecordRepository {}
