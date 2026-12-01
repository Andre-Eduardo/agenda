import {Injectable} from '@nestjs/common';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMember, ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {UserId} from '@domain/user/entities';
import {ClinicMemberMapper} from '@infrastructure/mappers/clinic-member.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class ClinicMemberPrismaRepository extends PrismaRepository implements ClinicMemberRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: ClinicMemberMapper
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

        await this.prisma.clinicMember.upsert({
            where: {id: data.id},
            create: data,
            update: data,
        });
    }
}
