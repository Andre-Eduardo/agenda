import {EntityId} from '@domain/@shared/entity/id';
import type {UserId} from '@domain/user/entities';

export class UserSessionId extends EntityId<'UserSessionId'> {
    static from(value: string): UserSessionId {
        return new UserSessionId(value);
    }

    static generate(): UserSessionId {
        return new UserSessionId();
    }
}

export type SessionRevocationReason =
    | 'SIGN_OUT'
    | 'PASSWORD_CHANGED'
    | 'USER_DISABLED'
    | 'MEMBER_DISABLED'
    | 'ENDED_BY_USER'
    | 'REFRESH_REUSE';

type UserSessionProps = {
    id: UserSessionId;
    userId: UserId;
    familyId: UserSessionId;
    createdAt: Date;
    lastUsedAt: Date;
    expiresAt: Date;
    revokedAt: Date | null;
    ip: string;
    userAgent: string | null;
};

export class UserSession {
    constructor(readonly props: UserSessionProps) {}

    static create(userId: UserId, ip: string, userAgent: string | null, refreshTtl: number): UserSession {
        const now = new Date();

        return new UserSession({
            id: UserSessionId.generate(),
            userId,
            familyId: UserSessionId.generate(),
            createdAt: now,
            lastUsedAt: now,
            expiresAt: new Date(now.getTime() + refreshTtl * 1000),
            revokedAt: null,
            ip,
            userAgent,
        });
    }

    isActiveAt(now: Date): boolean {
        return this.props.revokedAt === null && this.props.expiresAt > now;
    }
}
