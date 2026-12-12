import {Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {ClinicalCipher} from '@domain/@shared/crypto/clinical-cipher';
import {PaginatedList, Pagination} from '@domain/@shared/repository';
import {toEnumOrNull} from '@domain/@shared/utils';
import type {AppointmentId} from '@domain/appointment/entities';
import {ClinicId} from '@domain/clinic/entities';
import {Record, RecordId} from '@domain/record/entities/record.entity';
import {RecordRepository, RecordSearchFilter, RecordSortOptions} from '@domain/record/record.repository';
import {transformClinicalFields} from '@infrastructure/crypto/clinical-fields';
import {RecordMapper, type RecordModel} from '@infrastructure/mappers/record.mapper';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

/** Texto livre do prontuário, gravado cifrado (F25). */
export const RECORD_TEXT_FIELDS = [
    'title',
    'description',
    'subjective',
    'objective',
    'assessment',
    'plan',
    'freeNotes',
] as const satisfies ReadonlyArray<keyof PrismaClient.Record>;

/** Com o texto cifrado, a busca por termo decifra no máximo tantos registros (os mais recentes). */
export const RECORD_TERM_SCAN_LIMIT = 2000;

@Injectable()
export class RecordPrismaRepository extends PrismaRepository implements RecordRepository {
    constructor(
        readonly prismaProvider: PrismaProvider,
        private readonly mapper: RecordMapper,
        private readonly cipher: ClinicalCipher
    ) {
        super(prismaProvider);
    }

    async lockForChange(id: RecordId, clinicId: ClinicId): Promise<void> {
        await this.prisma.$queryRaw`
            SELECT "id" FROM "record"
            WHERE "id" = ${id.toString()}::uuid AND "clinic_id" = ${clinicId.toString()}::uuid AND "deleted_at" IS NULL
            FOR UPDATE
        `;
    }

    async findById(id: RecordId): Promise<Record | null> {
        const record = await this.prisma.record.findFirst({
            where: {
                id: id.toString(),
                deletedAt: null,
                patient: {deletedAt: null},
            },
            include: {
                files: true,
            },
        });

        return record === null ? null : this.toDomain(record);
    }

    /** Soft delete: the clinical record is retained, only hidden from every read. */
    async delete(id: RecordId): Promise<void> {
        await this.prisma.record.updateMany({
            where: {id: id.toString(), deletedAt: null},
            data: this.softDeleteData(),
        });
    }

    async search(
        pagination: Pagination<RecordSortOptions>,
        filter: RecordSearchFilter = {}
    ): Promise<PaginatedList<Record>> {
        const patientIds = filter.patientIds?.map((id) => id.toString());
        const accessScope: PrismaClient.Prisma.RecordWhereInput | undefined = filter.accessPatientIds
            ? {
                  OR: [
                      {patientId: {in: filter.accessPatientIds.map((id) => id.toString())}},
                      {id: {in: (filter.allowedRecordIds ?? []).map((id) => id.toString())}},
                  ],
              }
            : undefined;
        const deniedScope: PrismaClient.Prisma.RecordWhereInput | undefined = filter.deniedRecordIds?.length
            ? {id: {notIn: filter.deniedRecordIds.map((id) => id.toString())}}
            : undefined;
        const readableScope: PrismaClient.Prisma.RecordWhereInput | undefined = filter.readableBy
            ? {
                  OR: [
                      ...(filter.readableBy.memberId === null
                          ? []
                          : [{createdByMemberId: filter.readableBy.memberId.toString()}]),
                      {
                          id: {in: filter.readableBy.recordIds.map((id) => id.toString())},
                          confidentiality: PrismaClient.RecordConfidentiality.AUTHOR_ONLY,
                      },
                  ],
              }
            : undefined;
        const where: PrismaClient.Prisma.RecordWhereInput = {
            AND: [accessScope, deniedScope, readableScope].filter((scope) => scope !== undefined),
            id: filter.ids ? {in: filter.ids.map((id) => id.toString())} : undefined,
            clinicId: filter.clinicId ? filter.clinicId.toString() : undefined,
            patientId: filter.patientId?.toString() ?? (patientIds ? {in: patientIds} : undefined),
            createdByMemberId: filter.createdByMemberId ? filter.createdByMemberId.toString() : undefined,
            responsibleProfessionalId: filter.responsibleProfessionalId
                ? filter.responsibleProfessionalId.toString()
                : undefined,
            appointmentId: filter.appointmentId ? filter.appointmentId.toString() : undefined,
            attendanceType: toEnumOrNull(PrismaClient.AttendanceType, filter.attendanceType) ?? undefined,
            clinicalStatus: toEnumOrNull(PrismaClient.ClinicalStatusTag, filter.clinicalStatus) ?? undefined,
            source: toEnumOrNull(PrismaClient.RecordSource, filter.source) ?? undefined,
            confidentiality: toEnumOrNull(PrismaClient.RecordConfidentiality, filter.confidentiality) ?? undefined,
            eventDate:
                filter.dateStart || filter.dateEnd
                    ? {
                          gte: filter.dateStart,
                          lte: filter.dateEnd,
                      }
                    : undefined,
            deletedAt: null,
            patient: {deletedAt: null},
        };

        if (filter.term) return this.searchByTerm(pagination, where, filter.term);

        const [data, totalCount] = await Promise.all([
            this.prisma.record.findMany({
                where,
                include: {files: true},
                ...this.normalizePagination(pagination, {createdAt: 'desc'}),
            }),
            this.prisma.record.count({where}),
        ]);

        return {
            data: await Promise.all(data.map((item) => this.toDomain(item))),
            totalCount,
        };
    }

    async countByAppointmentIds(clinicId: ClinicId, appointmentIds: AppointmentId[]): Promise<Map<string, number>> {
        if (appointmentIds.length === 0) return new Map();

        const groups = await this.prisma.record.groupBy({
            by: ['appointmentId'],
            where: {
                clinicId: clinicId.toString(),
                appointmentId: {in: appointmentIds.map((id) => id.toString())},
                deletedAt: null,
            },
            _count: {_all: true},
        });

        return new Map(
            groups.flatMap((group) => (group.appointmentId === null ? [] : [[group.appointmentId, group._count._all]]))
        );
    }

    async save(record: Record): Promise<void> {
        const {files, ...plain} = this.mapper.toPersistence(record);
        const recordData = await transformClinicalFields(
            this.cipher,
            'encrypt',
            record.clinicId,
            'record',
            plain.id,
            plain,
            RECORD_TEXT_FIELDS
        );

        await this.prisma.record.upsert({
            where: {id: recordData.id},
            create: recordData,
            update: recordData,
        });
    }

    /**
     * O texto fica cifrado no banco, então o termo é procurado na descrição já decifrada, entre os
     * registros mais recentes que passam pelos demais filtros.
     */
    private async searchByTerm(
        pagination: Pagination<RecordSortOptions>,
        where: PrismaClient.Prisma.RecordWhereInput,
        term: string
    ): Promise<PaginatedList<Record>> {
        const {skip, take, orderBy} = this.normalizePagination(pagination, {createdAt: 'desc'});
        const rows = await this.prisma.record.findMany({
            where,
            include: {files: true},
            orderBy,
            take: RECORD_TERM_SCAN_LIMIT,
        });
        const needle = term.toLocaleLowerCase();
        const records = await Promise.all(rows.map((row) => this.toDomain(row)));
        const matches = records.filter((record) => record.description?.toLocaleLowerCase().includes(needle));
        const start = skip ?? 0;

        return {data: matches.slice(start, start + take), totalCount: matches.length};
    }

    private async toDomain(model: RecordModel): Promise<Record> {
        const plain = await transformClinicalFields(
            this.cipher,
            'decrypt',
            ClinicId.from(model.clinicId),
            'record',
            model.id,
            model,
            RECORD_TEXT_FIELDS
        );

        return this.mapper.toDomain(plain);
    }
}
