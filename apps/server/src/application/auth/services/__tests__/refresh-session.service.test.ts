import {mock} from 'jest-mock-extended';
import {unknownActor} from '@domain/@shared/actor';
import {UnauthenticatedException} from '@domain/@shared/exceptions';
import type {AtomicExecutor} from '@domain/@shared/repository';
import type {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {GlobalRole} from '@domain/auth';
import {UserSession} from '@domain/auth/entities/user-session';
import type {UserSessionRepository} from '@domain/auth/user-session.repository';
import type {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {fakeUser} from '@domain/user/entities/__tests__/fake-user';
import type {UserRepository} from '@domain/user/user.repository';
import {JsonWebTokenProvider} from '@infrastructure/auth/jwt';
import {RefreshSessionService} from '../refresh-session.service';
import {createRefreshToken, hashRefreshToken} from '../refresh-token';
import {SessionAccess} from '../session-access';

describe('RefreshSessionService', () => {
    const actor = {...unknownActor, ip: '127.0.0.1'};
    const now = new Date('2026-12-10T10:00:00Z');

    function setup() {
        const user = fakeUser({globalRole: GlobalRole.OWNER, clinicMembers: []});
        const sessions = mock<UserSessionRepository>();
        const users = mock<UserRepository>();
        const audit = mock<AuditLogRepository>();
        const atomics = mock<AtomicExecutor>();
        const sessionAccess = new SessionAccess(
            mock<ClinicMemberRepository>(),
            new JsonWebTokenProvider(900, 'secret')
        );
        const service = new RefreshSessionService(sessions, users, sessionAccess, audit, atomics);
        const session = UserSession.create(user.id, actor.ip, null, 1209600);
        const original = createRefreshToken();

        atomics.runAtomically.mockImplementation((operation) => operation());
        users.findById.mockResolvedValue(user);
        sessions.findByRefreshHash.mockResolvedValue({session, used: false});
        sessions.rotate.mockResolvedValue(true);

        return {service, user, sessions, audit, atomics, session, original};
    }

    beforeEach(() => jest.useFakeTimers({now}));
    afterEach(() => jest.useRealTimers());

    it('replaces the refresh hash and issues a short access token for the same session', async () => {
        const {service, session, sessions, original} = setup();

        const credentials = await service.execute({actor, payload: {value: original.value, clinicMemberId: null}});

        expect(credentials.token.sessionId).toEqual(session.props.id);
        expect(credentials.token.expirationTime).toEqual(new Date(now.getTime() + 900_000));
        expect(credentials.refresh.expiresAt).toEqual(session.props.expiresAt);
        expect(credentials.refresh.value).not.toBe(original.value);
        expect(sessions.rotate).toHaveBeenCalledWith(
            session.props.id,
            original.hash,
            hashRefreshToken(credentials.refresh.value),
            now
        );
    });

    it('revokes the entire family and records the reuse before returning unauthorized', async () => {
        const {service, user, session, sessions, audit, atomics, original} = setup();

        sessions.findByRefreshHash
            .mockResolvedValueOnce({session, used: false})
            .mockResolvedValueOnce({session, used: true});
        const committed = jest.fn();

        atomics.runAtomically.mockImplementation(async (operation) => {
            const result = await operation();

            committed();

            return result;
        });

        await expect(service.execute({actor, payload: {value: original.value, clinicMemberId: null}})).rejects.toThrow(
            UnauthenticatedException
        );

        expect(committed).toHaveBeenCalledTimes(1);
        expect(sessions.revoke).toHaveBeenCalledWith({familyId: session.props.familyId}, 'REFRESH_REUSE');
        expect(audit.append).toHaveBeenCalledWith({
            clinicId: null,
            actorUserId: user.id.toString(),
            actorMemberId: null,
            resource: 'AUTH',
            resourceId: session.props.id.toString(),
            action: 'AUTH:REFRESH_REUSE',
            result: 'DENIED',
            statusCode: 401,
            ip: actor.ip,
        });
        expect(sessions.rotate).not.toHaveBeenCalled();
    });

    it('rejects an expired session without rotating or extending it', async () => {
        const {service, session, sessions, audit, original} = setup();

        jest.setSystemTime(session.props.expiresAt);

        await expect(service.execute({actor, payload: {value: original.value, clinicMemberId: null}})).rejects.toThrow(
            UnauthenticatedException
        );

        expect(sessions.rotate).not.toHaveBeenCalled();
        expect(audit.append).not.toHaveBeenCalled();
    });
});
