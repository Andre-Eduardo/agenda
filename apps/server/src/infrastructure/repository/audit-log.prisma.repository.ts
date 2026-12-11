import {randomUUID} from 'node:crypto';
import {Injectable} from '@nestjs/common';
import {AuditLogRepository, NewAuditLogEntry} from '@domain/audit/audit-log.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

@Injectable()
export class AuditLogPrismaRepository implements AuditLogRepository {
    constructor(private readonly prismaProvider: PrismaProvider) {}

    async append(entry: NewAuditLogEntry): Promise<void> {
        await this.prismaProvider.client.auditLog.create({data: {id: randomUUID(), ...entry}});
    }

    async search(clinicId: string, page: number, pageSize: number) {
        const where = {clinicId, actorMemberId: {not: null}};
        const [data, totalCount] = await this.prismaProvider.client.$transaction([
            this.prismaProvider.client.auditLog.findMany({
                where,
                orderBy: [{occurredAt: 'desc'}, {id: 'desc'}],
                skip: (page - 1) * pageSize,
                take: pageSize,
            }),
            this.prismaProvider.client.auditLog.count({where}),
        ]);

        return {
            data: data.flatMap((entry) =>
                entry.actorMemberId === null
                    ? []
                    : [{...entry, clinicId, actorMemberId: entry.actorMemberId, result: this.toResult(entry.result)}]
            ),
            totalCount,
        };
    }

    private toResult(value: string): 'SUCCESS' | 'DENIED' | 'ERROR' {
        if (value === 'SUCCESS' || value === 'DENIED' || value === 'ERROR') {
            return value;
        }

        throw new Error(`Unknown audit result: ${value}`);
    }
}
