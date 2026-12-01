import type {ClinicMember, ClinicMemberId, ClinicMemberRole} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {UserId} from '@domain/user/entities';

export type ClinicMemberSearchFilter = {
    clinicId?: ClinicId;
    userId?: UserId;
    roles?: ClinicMemberRole[];
    isActive?: boolean;
};

export interface ClinicMemberRepository {
    /** Serializes team and license changes for this clinic inside a transaction. */
    lockForClinicChange(clinicId: ClinicId): Promise<void>;
    findById(id: ClinicMemberId): Promise<ClinicMember | null>;
    findByClinicAndUser(clinicId: ClinicId, userId: UserId): Promise<ClinicMember | null>;
    findByUserId(userId: UserId): Promise<ClinicMember[]>;
    /** Members of the clinic's team. Global support accesses are left out. */
    findByClinicId(clinicId: ClinicId): Promise<ClinicMember[]>;
    findDisplayNamesByIds(clinicId: ClinicId, ids: ClinicMemberId[]): Promise<Map<string, string>>;
    save(member: ClinicMember): Promise<void>;
}

export abstract class ClinicMemberRepository {}
