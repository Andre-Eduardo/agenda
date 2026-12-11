import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {SignInDto} from '@application/auth/dtos';
import {LoginAttempts} from '@application/auth/services/login-attempts';
import {createRefreshToken} from '@application/auth/services/refresh-token';
import {SessionAccess} from '@application/auth/services/session-access';
import {UnauthenticatedActor} from '@domain/@shared/actor';
import {AccessDeniedException, AccessDeniedReason} from '@domain/@shared/exceptions';
import {AtomicExecutor} from '@domain/@shared/repository';
import {UserSession} from '@domain/auth/entities/user-session';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {EventDispatcher} from '@domain/event';
import type {Token} from '@domain/user/token';
import {UserRepository} from '@domain/user/user.repository';
import {EnvConfigService} from '@infrastructure/config';

type SignInInput = SignInDto & {userAgent?: string | null};

export type SessionCredentials = {
    token: Token;
    refresh: {value: string; expiresAt: Date};
    clinicMemberId: ClinicMemberId | null;
};

@Injectable()
export class SignInService implements ApplicationService<SignInInput, SessionCredentials, UnauthenticatedActor> {
    constructor(
        private readonly userRepository: UserRepository,
        private readonly sessions: UserSessionRepository,
        private readonly sessionAccess: SessionAccess,
        private readonly attempts: LoginAttempts,
        private readonly config: EnvConfigService,
        private readonly atomicExecutor: AtomicExecutor,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor, payload}: Command<SignInInput, UnauthenticatedActor>): Promise<SessionCredentials> {
        const {username, password} = payload;
        const {ip} = actor;
        const account = await this.userRepository.findByUsername(username);

        if (account === null) {
            this.attempts.checkPair(username, ip);
            this.attempts.recordFailure(username, ip);
            throw new AccessDeniedException('Incorrect username or password.', AccessDeniedReason.UNKNOWN_USER);
        }

        const result = await this.atomicExecutor.runAtomically(async () => {
            await this.userRepository.lockForAuthChange(account.id);
            const user = await this.userRepository.findById(account.id);

            if (user === null || !user.username.equals(username)) {
                throw new AccessDeniedException('Incorrect username or password.', AccessDeniedReason.UNKNOWN_USER);
            }

            const credentialVersion = user.password.fingerprint();

            if (await this.userRepository.isPasswordResetRequired(user.id)) return resetRequired();
            this.attempts.checkPair(username, ip, credentialVersion);

            try {
                await user.signIn(password);
            } catch (error) {
                if (!(error instanceof AccessDeniedException) || error.reason !== AccessDeniedReason.BAD_CREDENTIALS) {
                    throw error;
                }

                if (this.attempts.recordFailure(username, ip, credentialVersion)) {
                    await this.userRepository.setPasswordResetRequired(user.id, true);

                    return resetRequired();
                }

                return error;
            }

            const access = await this.sessionAccess.resolve(user, payload.clinicMemberId);

            if (!access.allowed) {
                throw new AccessDeniedException(
                    'The user is not allowed to access the system.',
                    AccessDeniedReason.NOT_ALLOWED
                );
            }

            this.attempts.clearPair(username, ip, credentialVersion);

            const session = UserSession.create(user.id, ip, payload.userAgent ?? null, this.config.auth.refreshTtl);
            const refresh = createRefreshToken();
            const token = await this.sessionAccess.issue(user, session.props.id, access);

            await this.sessions.create(session, refresh.hash);

            this.eventDispatcher.dispatch({...actor, userId: user.id}, user);

            return {
                token,
                refresh: {value: refresh.value, expiresAt: session.props.expiresAt},
                clinicMemberId: access.selected?.id ?? null,
            };
        });

        if (result instanceof AccessDeniedException) throw result;

        return result;
    }
}

function resetRequired(): AccessDeniedException {
    return new AccessDeniedException(
        'Reset your password to sign in again.',
        AccessDeniedReason.PASSWORD_RESET_REQUIRED
    );
}
