import {Inject, Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {createRefreshToken, hashRefreshToken} from '@application/auth/services/refresh-token';
import {SessionAccess} from '@application/auth/services/session-access';
import type {SessionCredentials} from '@application/auth/services/sign-in.service';
import type {UnauthenticatedActor} from '@domain/@shared/actor';
import {UnauthenticatedException} from '@domain/@shared/exceptions';
import {AtomicExecutor} from '@domain/@shared/repository';
import {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {UserRepository} from '@domain/user/user.repository';

type RefreshSessionInput = {value?: string; clinicMemberId: ClinicMemberId | null};

@Injectable()
export class RefreshSessionService implements ApplicationService<
    RefreshSessionInput,
    SessionCredentials,
    UnauthenticatedActor
> {
    constructor(
        private readonly sessions: UserSessionRepository,
        private readonly users: UserRepository,
        private readonly sessionAccess: SessionAccess,
        @Inject(AuditLogRepository)
        private readonly auditLog: AuditLogRepository,
        private readonly atomicExecutor: AtomicExecutor
    ) {}

    async execute({actor, payload}: Command<RefreshSessionInput, UnauthenticatedActor>): Promise<SessionCredentials> {
        if (payload.value === undefined || !/^[\w-]{43}$/.test(payload.value)) {
            throw new UnauthenticatedException('Invalid refresh token.');
        }

        const hash = hashRefreshToken(payload.value);
        const initial = await this.sessions.findByRefreshHash(hash);

        if (initial === null) throw new UnauthenticatedException('Invalid refresh token.');

        const result = await this.atomicExecutor.runAtomically(async () => {
            const {userId} = initial.session.props;

            // Serialize rotations and credential changes. Read again after acquiring the lock:
            // a concurrent request may have moved this hash into the consumed-token history.
            await this.users.lockForAuthChange(userId);
            const match = await this.sessions.findByRefreshHash(hash);
            const now = new Date();

            if (match === null || !match.session.isActiveAt(now)) return null;

            const user = await this.users.findById(userId);

            if (user === null) return null;

            const {id, familyId, expiresAt} = match.session.props;
            const access = await this.sessionAccess.resolve(user, payload.clinicMemberId, true);

            if (match.used) {
                await this.sessions.revoke({familyId}, 'REFRESH_REUSE');
                await this.auditLog.append({
                    clinicId: access.selected?.clinicId.toString() ?? null,
                    actorUserId: userId.toString(),
                    actorMemberId: access.selected?.id.toString() ?? null,
                    resource: 'AUTH',
                    resourceId: id.toString(),
                    action: 'AUTH:REFRESH_REUSE',
                    result: 'DENIED',
                    statusCode: 401,
                    ip: actor.ip,
                });

                return null;
            }

            if (!access.allowed) return null;

            const refresh = createRefreshToken();

            if (!(await this.sessions.rotate(id, hash, refresh.hash, new Date()))) return null;

            return {
                token: await this.sessionAccess.issue(user, id, access),
                refresh: {value: refresh.value, expiresAt},
                clinicMemberId: access.selected?.id ?? null,
            };
        });

        // Throw after commit so reuse detection persists the revocation and audit record.
        if (result === null) throw new UnauthenticatedException('Invalid refresh token.');

        return result;
    }
}
