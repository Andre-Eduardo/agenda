import {Inject, Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {Prisma} from '@prisma/client';
import {toEnum, toEnumArray} from '@domain/@shared/utils';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {ProcedureId} from '@domain/procedure/procedure.entity';
import {
    DayPeriod,
    WaitlistEntry,
    WaitlistEntryId,
    WaitlistOffer,
    WaitlistOfferChannel,
    WaitlistOfferId,
    WaitlistOfferOutcome,
    type WaitlistSlot,
    WaitlistStatus,
} from '@domain/waitlist/entities';
import {
    type ListWaitlistFilter,
    WaitlistRepository,
    type WaitlistEntryView,
    type WaitlistScope,
} from '@domain/waitlist/waitlist.repository';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

const entryInclude = {
    patient: {select: {email: true, person: {select: {name: true, phone: true}}}},
} satisfies Prisma.WaitlistEntryInclude;

type EntryRow = Prisma.WaitlistEntryGetPayload<{include: typeof entryInclude}>;

type OpeningRow = {
    member_id: string;
    start_at: Date;
    end_at: Date;
    procedure_id: string | null;
    source_appointment_id: string;
};

/** Consultas nestes status ocupam o horário. */
const OCCUPYING = Prisma.raw(`('SCHEDULED', 'CONFIRMED', 'ARRIVED', 'CALLED', 'IN_PROGRESS', 'COMPLETED')`);

function utc(instant: Date): Prisma.Sql {
    return Prisma.sql`(${instant.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
}

function toLocalDate(value: Date | null): string | null {
    return value === null ? null : value.toISOString().slice(0, 10);
}

function fromLocalDate(value: string | null): Date | null {
    return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

function entryToDomain(row: PrismaClient.WaitlistEntry): WaitlistEntry {
    return new WaitlistEntry({
        id: WaitlistEntryId.from(row.id),
        clinicId: ClinicId.from(row.clinicId),
        patientId: PatientId.from(row.patientId),
        professionalMemberId: row.professionalMemberId === null ? null : ClinicMemberId.from(row.professionalMemberId),
        procedureId: row.procedureId === null ? null : ProcedureId.from(row.procedureId),
        weekdays: row.weekdays,
        periods: toEnumArray(DayPeriod, row.periods),
        earliestDate: toLocalDate(row.earliestDate),
        note: row.note,
        status: toEnum(WaitlistStatus, row.status),
        createdByMemberId: ClinicMemberId.from(row.createdByMemberId),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    });
}

function toView(row: EntryRow): WaitlistEntryView {
    return {
        entry: entryToDomain(row),
        patientName: row.patient.person.name,
        patientPhone: row.patient.person.phone,
        patientEmail: row.patient.email,
    };
}

function offerToDomain(row: PrismaClient.WaitlistOffer): WaitlistOffer {
    return new WaitlistOffer({
        id: WaitlistOfferId.from(row.id),
        clinicId: ClinicId.from(row.clinicId),
        entryId: WaitlistEntryId.from(row.entryId),
        patientId: PatientId.from(row.patientId),
        memberId: ClinicMemberId.from(row.memberId),
        slotStart: row.slotStart,
        slotEnd: row.slotEnd,
        procedureId: row.procedureId === null ? null : ProcedureId.from(row.procedureId),
        sourceAppointmentId: row.sourceAppointmentId === null ? null : AppointmentId.from(row.sourceAppointmentId),
        channel: toEnum(WaitlistOfferChannel, row.channel),
        providerMessageId: row.providerMessageId,
        sentAt: row.sentAt,
        sentByMemberId: ClinicMemberId.from(row.sentByMemberId),
        outcome: toEnum(WaitlistOfferOutcome, row.outcome),
        resolvedAt: row.resolvedAt,
        appointmentId: row.appointmentId === null ? null : AppointmentId.from(row.appointmentId),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    });
}

@Injectable()
export class WaitlistPrismaRepository extends PrismaRepository implements WaitlistRepository {
    constructor(@Inject(PrismaProvider) prismaProvider: PrismaProvider) {
        super(prismaProvider);
    }

    async findEntry(clinicId: ClinicId, id: WaitlistEntryId): Promise<WaitlistEntryView | null> {
        const row = await this.prisma.waitlistEntry.findFirst({
            where: {id: id.toString(), clinicId: clinicId.toString()},
            include: entryInclude,
        });

        return row === null ? null : toView(row);
    }

    async listEntries(clinicId: ClinicId, filter: ListWaitlistFilter): Promise<WaitlistEntryView[]> {
        const rows = await this.prisma.waitlistEntry.findMany({
            where: {
                clinicId: clinicId.toString(),
                status: {in: filter.statuses.map((status) => toEnum(PrismaClient.WaitlistStatus, status))},
                patientId: filter.patientId?.toString(),
                patient: {deletedAt: null},
                ...(filter.scope === null
                    ? {}
                    : {
                          OR: [
                              {professionalMemberId: null},
                              {professionalMemberId: {in: filter.scope.map((id) => id.toString())}},
                          ],
                      }),
            },
            include: entryInclude,
            orderBy: [{createdAt: 'asc'}, {id: 'asc'}],
            take: 500,
        });

        return rows.map(toView);
    }

    async saveEntry(entry: WaitlistEntry): Promise<void> {
        const data = {
            clinicId: entry.clinicId.toString(),
            patientId: entry.patientId.toString(),
            professionalMemberId: entry.professionalMemberId?.toString() ?? null,
            procedureId: entry.procedureId?.toString() ?? null,
            weekdays: entry.weekdays,
            periods: entry.periods.map((period) => toEnum(PrismaClient.DayPeriod, period)),
            earliestDate: fromLocalDate(entry.earliestDate),
            note: entry.note,
            status: toEnum(PrismaClient.WaitlistStatus, entry.status),
            createdByMemberId: entry.createdByMemberId.toString(),
            createdAt: entry.createdAt,
            updatedAt: entry.updatedAt,
        };

        await this.prisma.waitlistEntry.upsert({
            where: {id: entry.id.toString()},
            create: {id: entry.id.toString(), ...data},
            update: data,
        });
    }

    async findOffer(clinicId: ClinicId, id: WaitlistOfferId): Promise<WaitlistOffer | null> {
        const row = await this.prisma.waitlistOffer.findFirst({
            where: {id: id.toString(), clinicId: clinicId.toString()},
        });

        return row === null ? null : offerToDomain(row);
    }

    async offersForSlot(clinicId: ClinicId, memberId: ClinicMemberId, slotStart: Date): Promise<WaitlistOffer[]> {
        const rows = await this.prisma.waitlistOffer.findMany({
            where: {clinicId: clinicId.toString(), memberId: memberId.toString(), slotStart},
            orderBy: [{sentAt: 'asc'}, {id: 'asc'}],
        });

        return rows.map(offerToDomain);
    }

    async pendingOffersOfEntry(entryId: WaitlistEntryId): Promise<WaitlistOffer[]> {
        const rows = await this.prisma.waitlistOffer.findMany({
            where: {entryId: entryId.toString(), outcome: PrismaClient.WaitlistOfferOutcome.PENDING},
        });

        return rows.map(offerToDomain);
    }

    async countOffersSince(patientIds: readonly PatientId[], since: Date): Promise<Map<string, number>> {
        if (patientIds.length === 0) return new Map();

        const rows = await this.prisma.waitlistOffer.groupBy({
            by: ['patientId'],
            where: {patientId: {in: patientIds.map((id) => id.toString())}, sentAt: {gte: since}},
            _count: {_all: true},
        });

        return new Map(rows.map((row) => [row.patientId, row._count._all]));
    }

    async saveOffer(offer: WaitlistOffer): Promise<void> {
        const data = {
            clinicId: offer.clinicId.toString(),
            entryId: offer.entryId.toString(),
            patientId: offer.patientId.toString(),
            memberId: offer.memberId.toString(),
            slotStart: offer.slotStart,
            slotEnd: offer.slotEnd,
            procedureId: offer.procedureId?.toString() ?? null,
            sourceAppointmentId: offer.sourceAppointmentId?.toString() ?? null,
            channel: toEnum(PrismaClient.WaitlistOfferChannel, offer.channel),
            providerMessageId: offer.providerMessageId,
            sentAt: offer.sentAt,
            sentByMemberId: offer.sentByMemberId.toString(),
            outcome: toEnum(PrismaClient.WaitlistOfferOutcome, offer.outcome),
            resolvedAt: offer.resolvedAt,
            appointmentId: offer.appointmentId?.toString() ?? null,
            createdAt: offer.createdAt,
            updatedAt: offer.updatedAt,
        };

        await this.prisma.waitlistOffer.upsert({
            where: {id: offer.id.toString()},
            create: {id: offer.id.toString(), ...data},
            update: data,
        });
    }

    async openings(clinicId: ClinicId, scope: WaitlistScope, from: Date, until: Date): Promise<WaitlistSlot[]> {
        const scopeSql =
            scope === null
                ? Prisma.empty
                : Prisma.sql`AND c.attended_by_member_id = ANY(${scope.map((id) => id.toString())}::uuid[])`;
        const rows = await this.prisma.$queryRaw<OpeningRow[]>`
            SELECT DISTINCT ON (c.attended_by_member_id, c.start_at)
                   c.attended_by_member_id::text AS member_id, c.start_at, c.end_at,
                   c.procedure_id::text AS procedure_id, c.id::text AS source_appointment_id
            FROM appointment c
            WHERE c.clinic_id = ${clinicId.toString()}::uuid AND c.deleted_at IS NULL AND c.status = 'CANCELLED'
              AND c.start_at >= ${utc(from)} AND c.start_at < ${utc(until)}
              ${scopeSql}
              AND NOT EXISTS (
                  SELECT 1 FROM appointment o
                  WHERE o.attended_by_member_id = c.attended_by_member_id AND o.deleted_at IS NULL
                    AND o.status IN ${OCCUPYING} AND o.start_at < c.end_at AND o.end_at > c.start_at
              )
              AND NOT EXISTS (
                  SELECT 1 FROM waitlist_offer w
                  WHERE w.member_id = c.attended_by_member_id AND w.slot_start = c.start_at AND w.outcome = 'ACCEPTED'
              )
            ORDER BY c.attended_by_member_id, c.start_at, c.canceled_at DESC NULLS LAST
        `;

        return rows
            .map((row) => ({
                memberId: ClinicMemberId.from(row.member_id),
                startAt: row.start_at,
                endAt: row.end_at,
                procedureId: row.procedure_id === null ? null : ProcedureId.from(row.procedure_id),
                sourceAppointmentId: AppointmentId.from(row.source_appointment_id),
            }))
            .toSorted((a, b) => a.startAt.getTime() - b.startAt.getTime());
    }
}
