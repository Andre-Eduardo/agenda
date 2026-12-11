import {Injectable} from '@nestjs/common';
import type {Prisma} from '@prisma/client';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMember, ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {UserId} from '@domain/user/entities';
import {UserRepository} from '@domain/user/user.repository';
import {ClinicMemberMapper} from '@infrastructure/mappers/clinic-member.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class ClinicMemberPrismaRepository extends PrismaRepository implements ClinicMemberRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: ClinicMemberMapper,
        private readonly users: UserRepository,
        private readonly sessions: UserSessionRepository
    ) {
        super(prismaProvider);
    }

    async lockForClinicChange(clinicId: ClinicId): Promise<void> {
        await this.prisma.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`clinic-team:${clinicId.toString()}`}))`;
    }

    async findById(id: ClinicMemberId): Promise<ClinicMember | null> {
        const member = await this.prisma.clinicMember.findFirst({
            where: {id: id.toString(), deletedAt: null},
        });

        return member === null ? null : this.mapper.toDomain(member);
    }

    async findByClinicAndUser(clinicId: ClinicId, userId: UserId): Promise<ClinicMember | null> {
        const member = await this.prisma.clinicMember.findFirst({
            where: {
                clinicId: clinicId.toString(),
                userId: userId.toString(),
                deletedAt: null,
            },
        });

        return member === null ? null : this.mapper.toDomain(member);
    }

    async findByUserId(userId: UserId): Promise<ClinicMember[]> {
        const members = await this.prisma.clinicMember.findMany({
            where: {userId: userId.toString(), deletedAt: null},
        });

        return members.map((m) => this.mapper.toDomain(m));
    }

    /** Equipe da clínica: acessos de suporte global não são funcionários e ficam de fora. */
    async findByClinicId(clinicId: ClinicId): Promise<ClinicMember[]> {
        const members = await this.prisma.clinicMember.findMany({
            where: {clinicId: clinicId.toString(), deletedAt: null, supportAccess: false},
        });

        return members.map((m) => this.mapper.toDomain(m));
    }

    async findDisplayNamesByIds(clinicId: ClinicId, ids: ClinicMemberId[]): Promise<Map<string, string>> {
        if (ids.length === 0) return new Map();

        const members = await this.prisma.clinicMember.findMany({
            where: {
                clinicId: clinicId.toString(),
                id: {in: ids.map((id) => id.toString())},
            },
            select: {id: true, displayName: true, user: {select: {name: true}}},
        });

        return new Map(members.map((member) => [member.id, member.displayName?.trim() || member.user.name]));
    }

    async save(member: ClinicMember): Promise<void> {
        const data = this.mapper.toPersistence(member);

        if (data.isActive && data.deletedAt === null) {
            await this.upsert(data);

            return;
        }

        await this.prismaProvider.runAtomically(async () => {
            await this.users.lockForAuthChange(member.userId);
            const previous = await this.prisma.clinicMember.findUnique({
                where: {id: data.id},
                select: {isActive: true, deletedAt: true},
            });

            await this.upsert(data);

            if (previous?.isActive === true && previous.deletedAt === null) {
                await this.sessions.revoke({userId: member.userId}, 'MEMBER_DISABLED');
            }
        });
    }

    private async upsert(data: Prisma.ClinicMemberUncheckedCreateInput): Promise<void> {
        await this.prisma.clinicMember.upsert({
            where: {id: data.id},
            create: data,
            update: data,
        });
    }
}
