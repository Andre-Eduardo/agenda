import {Injectable} from '@nestjs/common';
import type {SessionRevocationReason, UserSession, UserSessionId} from '@domain/auth/entities/user-session';
import {RefreshTokenMatch, UserSessionRepository} from '@domain/auth/user-session.repository';
import type {UserId} from '@domain/user/entities';
import {UserSessionMapper} from '@infrastructure/mappers/user-session.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

const CACHE_TTL_MS = 60_000;
const CACHE_LIMIT = 10_000;

@Injectable()
export class UserSessionPrismaRepository extends PrismaRepository implements UserSessionRepository {
    private readonly activeSessions = new Map<string, {userId: string; until: number}>();
    private revocationVersion = 0;

    // eslint-disable-next-line no-useless-constructor -- NestJS requires explicit constructor metadata for DI
    constructor(readonly prismaProvider: PrismaProvider) {
        super(prismaProvider);
    }

    async create(session: UserSession, refreshTokenHash: string): Promise<void> {
        await this.prisma.userSession.create({data: UserSessionMapper.toPersistence(session, refreshTokenHash)});
    }

    async findByRefreshHash(hash: string): Promise<RefreshTokenMatch | null> {
        const current = await this.prisma.userSession.findUnique({where: {refreshTokenHash: hash}});

        if (current !== null) return {session: UserSessionMapper.toDomain(current), used: false};

        const used = await this.prisma.usedRefreshToken.findUnique({where: {hash}, include: {session: true}});

        return used === null ? null : {session: UserSessionMapper.toDomain(used.session), used: true};
    }

    async rotate(id: UserSessionId, previousHash: string, nextHash: string, now: Date): Promise<boolean> {
        const sessionId = id.toString();
        const updated = await this.prisma.userSession.updateMany({
            where: {id: sessionId, refreshTokenHash: previousHash, revokedAt: null, expiresAt: {gt: now}},
            data: {refreshTokenHash: nextHash, lastUsedAt: now},
        });

        if (updated.count === 0) return false;

        await this.prisma.usedRefreshToken.create({data: {hash: previousHash, sessionId}});

        return true;
    }

    async revoke(
        selection: Parameters<UserSessionRepository['revoke']>[0],
        reason: SessionRevocationReason
    ): Promise<void> {
        const where =
            'familyId' in selection
                ? {familyId: selection.familyId.toString()}
                : {userId: selection.userId.toString(), id: selection.id?.toString()};

        const revoked = await this.prisma.userSession.updateManyAndReturn({
            where: {...where, revokedAt: null},
            data: {revokedAt: new Date(), revokedReason: reason},
            select: {id: true},
        });

        if (revoked.length === 0) return;

        this.prismaProvider.defer(() => {
            this.revocationVersion += 1;
            for (const {id} of revoked) this.activeSessions.delete(id);
        });
    }

    async listActive(userId: UserId): Promise<UserSession[]> {
        const sessions = await this.prisma.userSession.findMany({
            where: {userId: userId.toString(), revokedAt: null, expiresAt: {gt: new Date()}},
            orderBy: [{lastUsedAt: 'desc'}, {id: 'desc'}],
        });

        return sessions.map((session) => UserSessionMapper.toDomain(session));
    }

    async isActive(userId: UserId, id: UserSessionId): Promise<boolean> {
        const sessionId = id.toString();
        const owner = userId.toString();
        const now = Date.now();
        const cached = this.activeSessions.get(sessionId);

        if (cached !== undefined && cached.until > now) return cached.userId === owner;

        this.activeSessions.delete(sessionId);

        const version = this.revocationVersion;
        const session = await this.prisma.userSession.findFirst({
            where: {id: sessionId, userId: owner, revokedAt: null, expiresAt: {gt: new Date(now)}},
            select: {expiresAt: true},
        });

        // A concurrent revocation may have committed while the lookup was in flight.
        if (version !== this.revocationVersion) return this.isActive(userId, id);

        if (session === null || session.expiresAt.getTime() <= Date.now()) return false;

        if (this.activeSessions.size >= CACHE_LIMIT) {
            const oldest = this.activeSessions.keys().next().value;

            if (oldest !== undefined) this.activeSessions.delete(oldest);
        }

        this.activeSessions.set(sessionId, {
            userId: owner,
            until: Math.min(now + CACHE_TTL_MS, session.expiresAt.getTime()),
        });

        return true;
    }
}
