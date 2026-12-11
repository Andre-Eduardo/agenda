import {Injectable} from '@nestjs/common';
import {canAccessAllClinics, GlobalRole} from '@domain/auth';
import type {UserSessionId} from '@domain/auth/entities/user-session';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMember, ClinicMemberId} from '@domain/clinic-member/entities';
import type {User} from '@domain/user/entities';
import {TokenProvider, TokenScope} from '@domain/user/token';

@Injectable()
export class SessionAccess {
    constructor(
        private readonly members: ClinicMemberRepository,
        private readonly tokens: TokenProvider
    ) {}

    async resolve(user: User, preferred?: ClinicMemberId | null, allowSupport = false) {
        const memberships = await Promise.all(user.clinicMembers.map((id) => this.members.findById(id)));
        const active = memberships.filter(
            (member): member is ClinicMember => member !== null && member.isActive && member.userId.equals(user.id)
        );
        const regular = active.filter((member) => !member.supportAccess);
        const selected =
            active.find(
                (member) =>
                    member.id.equals(preferred) &&
                    (!member.supportAccess || (allowSupport && canAccessAllClinics(user.globalRole)))
            ) ?? regular[0];

        return {
            allowed: regular.length > 0 || user.globalRole !== GlobalRole.NONE,
            selected,
            clinicMembers: regular.map((member) => ({clinicMemberId: member.id, clinicId: member.clinicId})),
        };
    }

    issue(user: User, sessionId: UserSessionId, access: Awaited<ReturnType<SessionAccess['resolve']>>) {
        return this.tokens.issue(user.id, {
            scope: [TokenScope.AUTH],
            sessionId,
            clinicMembers: access.clinicMembers,
            clinicMemberId: access.selected?.supportAccess ? undefined : access.selected?.id,
        });
    }
}
