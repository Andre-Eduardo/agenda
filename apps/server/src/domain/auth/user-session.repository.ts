import type {SessionRevocationReason, UserSession, UserSessionId} from '@domain/auth/entities/user-session';
import type {UserId} from '@domain/user/entities';

type SessionSelection = {userId: UserId; id?: UserSessionId} | {familyId: UserSessionId};

export type RefreshTokenMatch = {session: UserSession; used: boolean};

export interface UserSessionRepository {
    create(session: UserSession, refreshTokenHash: string): Promise<void>;

    findByRefreshHash(hash: string): Promise<RefreshTokenMatch | null>;

    rotate(id: UserSessionId, previousHash: string, nextHash: string, now: Date): Promise<boolean>;

    revoke(selection: SessionSelection, reason: SessionRevocationReason): Promise<void>;

    listActive(userId: UserId): Promise<UserSession[]>;

    isActive(userId: UserId, id: UserSessionId): Promise<boolean>;
}

export abstract class UserSessionRepository {}
