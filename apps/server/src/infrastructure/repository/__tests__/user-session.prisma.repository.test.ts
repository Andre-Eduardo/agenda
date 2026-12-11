import type {UserSession} from '@prisma/client';
import {mock, mockDeep} from 'jest-mock-extended';
import {UserSessionId} from '@domain/auth/entities/user-session';
import {UserId} from '@domain/user/entities';
import {PrismaProvider} from '../prisma/prisma.provider';
import type {PrismaService} from '../prisma/prisma.service';
import {UserSessionPrismaRepository} from '../user-session.prisma.repository';

describe('UserSessionPrismaRepository session status', () => {
    const now = new Date('2026-12-10T11:00:00Z');

    beforeEach(() => jest.useFakeTimers({now}));
    afterEach(() => jest.useRealTimers());

    function setup(expiresIn = 120_000) {
        const prisma = mockDeep<PrismaService>();
        const provider = mock<PrismaProvider>({client: prisma, defer: (callback) => callback()});
        const repository = new UserSessionPrismaRepository(provider);
        const id = UserSessionId.generate();
        const userId = UserId.generate();
        const expiresAt = new Date(now.getTime() + expiresIn);

        prisma.userSession.findFirst.mockResolvedValueOnce(mock<UserSession>({expiresAt}));
        prisma.userSession.findFirst.mockResolvedValue(null);

        return {prisma, repository, id, userId};
    }

    it('checks storage again within 60 seconds and scopes cached sessions to the owner', async () => {
        const {repository, prisma, id, userId} = setup();

        await expect(repository.isActive(userId, id)).resolves.toBe(true);
        await expect(repository.isActive(UserId.generate(), id)).resolves.toBe(false);
        jest.advanceTimersByTime(59_999);
        await expect(repository.isActive(userId, id)).resolves.toBe(true);
        expect(prisma.userSession.findFirst).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(1);
        await expect(repository.isActive(userId, id)).resolves.toBe(false);
        expect(prisma.userSession.findFirst).toHaveBeenCalledTimes(2);
    });

    it('invalidates a cached session immediately after revocation', async () => {
        const {repository, prisma, id, userId} = setup();

        prisma.userSession.updateManyAndReturn.mockResolvedValueOnce([mock({id: id.toString()})]);

        await expect(repository.isActive(userId, id)).resolves.toBe(true);

        await repository.revoke({id, userId}, 'SIGN_OUT');

        expect(prisma.userSession.updateManyAndReturn).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {id: id.toString(), userId: userId.toString(), revokedAt: null},
            })
        );
        await expect(repository.isActive(userId, id)).resolves.toBe(false);
    });

    it('never caches the active status past the session expiry', async () => {
        const {repository, id, userId} = setup(15_000);

        await expect(repository.isActive(userId, id)).resolves.toBe(true);
        jest.advanceTimersByTime(15_000);
        await expect(repository.isActive(userId, id)).resolves.toBe(false);
    });
});
