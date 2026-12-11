import {Injectable} from '@nestjs/common';
import {Prisma} from '@prisma/client';
import {PaginatedList, Pagination} from '@domain/@shared/repository';
import {Email} from '@domain/@shared/value-objects';
import {GlobalRole} from '@domain/auth';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {User, UserId} from '@domain/user/entities';
import {DuplicateEmailException, DuplicateUsernameException} from '@domain/user/user.exceptions';
import {UserRepository, UserSearchFilter, UserSortOptions} from '@domain/user/user.repository';
import {ObfuscatedPassword, Username} from '@domain/user/value-objects';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

const userSelect = Prisma.validator<Prisma.UserDefaultArgs>()({
    include: {
        members: {where: {deletedAt: null}},
    },
});

export type UserModel = Prisma.UserGetPayload<typeof userSelect>;

@Injectable()
export class UserPrismaRepository extends PrismaRepository implements UserRepository {
    // eslint-disable-next-line no-useless-constructor -- NestJS requires explicit constructor for DI
    constructor(readonly prismaProvider: PrismaProvider) {
        super(prismaProvider);
    }

    private static normalize(user: UserModel): User {
        return new User({
            ...user,
            id: UserId.from(user.id),
            username: Username.create(user.username),
            email: user.email === null ? null : Email.create(user.email),
            password: ObfuscatedPassword.decode(user.password),
            clinicMembers: user.members.map((member) => ClinicMemberId.from(member.id)),
            name: user.name,
            globalRole: GlobalRole[user.globalRole],
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            deletedAt: user.deletedAt,
        });
    }

    private static denormalize(user: User): Omit<UserModel, 'members' | 'passwordResetRequired'> {
        return {
            id: user.id.toString(),
            username: user.username.toString(),
            email: user.email?.toString() ?? null,
            password: user.password.encode(),
            name: user.name,
            phone: null,
            globalRole: user.globalRole,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            deletedAt: user.deletedAt ?? null,
        };
    }

    async lockForAuthChange(id: UserId): Promise<void> {
        await this.prisma.$queryRaw`SELECT id FROM "user" WHERE id = ${id.toString()}::uuid FOR UPDATE`;
    }

    async isPasswordResetRequired(id: UserId): Promise<boolean> {
        const user = await this.prisma.user.findUnique({
            where: {id: id.toString()},
            select: {passwordResetRequired: true},
        });

        return user?.passwordResetRequired ?? false;
    }

    async setPasswordResetRequired(id: UserId, required: boolean): Promise<void> {
        await this.prisma.user.update({where: {id: id.toString()}, data: {passwordResetRequired: required}});
    }

    async findById(id: UserId): Promise<User | null> {
        const user = await this.prisma.user.findUnique({
            where: {id: id.toString(), deletedAt: null},
            ...userSelect,
        });

        return user === null ? null : UserPrismaRepository.normalize(user);
    }

    async findByUsername(username: Username): Promise<User | null> {
        const user = await this.prisma.user.findUnique({
            where: {username: username.toString(), deletedAt: null},
            ...userSelect,
        });

        return user === null ? null : UserPrismaRepository.normalize(user);
    }

    async findByEmail(email: Email): Promise<User | null> {
        const user = await this.prisma.user.findUnique({
            where: {email: email.toString(), deletedAt: null},
            ...userSelect,
        });

        return user === null ? null : UserPrismaRepository.normalize(user);
    }

    async save(user: User): Promise<void> {
        const userModel = UserPrismaRepository.denormalize(user);

        try {
            await this.prisma.user.upsert({
                where: {id: userModel.id},
                create: userModel,
                update: userModel,
            });
        } catch (error) {
            if (this.checkUniqueViolation(error, 'username')) {
                throw new DuplicateUsernameException('Duplicate username.');
            }

            if (this.checkUniqueViolation(error, 'email')) {
                throw new DuplicateEmailException('Duplicate user email.');
            }

            throw error;
        }
    }

    async search(pagination: Pagination<UserSortOptions>, filter: UserSearchFilter = {}): Promise<PaginatedList<User>> {
        const where: Prisma.UserWhereInput = {
            id: filter.ids ? {in: filter.ids.map((id) => id.toString())} : undefined,
            globalRole: filter.globalRoles ? {in: filter.globalRoles} : undefined,
            OR: filter.term
                ? [
                      {name: {contains: filter.term, mode: 'insensitive'}},
                      {username: {contains: filter.term, mode: 'insensitive'}},
                      {email: {contains: filter.term, mode: 'insensitive'}},
                  ]
                : undefined,
            deletedAt: null,
        };

        const [data, totalCount] = await Promise.all([
            this.prisma.user.findMany({
                where,
                ...userSelect,
                ...this.normalizePagination(pagination, {createdAt: 'desc'}),
            }),
            this.prisma.user.count({where}),
        ]);

        return {
            data: data.map((item) => UserPrismaRepository.normalize(item)),
            totalCount,
        };
    }

    /** Soft delete. The username and email stay reserved, so a deleted user's credentials cannot be re-registered. */
    async delete(id: UserId): Promise<void> {
        await this.prisma.user.updateMany({
            where: {id: id.toString(), deletedAt: null},
            data: this.softDeleteData(),
        });
    }
}
