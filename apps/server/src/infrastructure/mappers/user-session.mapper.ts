import type {Prisma, UserSession as UserSessionModel} from '@prisma/client';
import {UserSession, UserSessionId} from '@domain/auth/entities/user-session';
import {UserId} from '@domain/user/entities';

export class UserSessionMapper {
    static toDomain({
        id,
        userId,
        familyId,
        createdAt,
        lastUsedAt,
        expiresAt,
        revokedAt,
        ip,
        userAgent,
    }: UserSessionModel): UserSession {
        return new UserSession({
            id: UserSessionId.from(id),
            userId: UserId.from(userId),
            familyId: UserSessionId.from(familyId),
            createdAt,
            lastUsedAt,
            expiresAt,
            revokedAt,
            ip,
            userAgent,
        });
    }

    static toPersistence(session: UserSession, refreshTokenHash: string): Prisma.UserSessionUncheckedCreateInput {
        const {id, userId, familyId, ...details} = session.props;

        return {
            ...details,
            id: id.toString(),
            userId: userId.toString(),
            familyId: familyId.toString(),
            refreshTokenHash,
        };
    }
}
