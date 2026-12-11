import {Inject, Injectable} from '@nestjs/common';
import * as PrismaClient from '@prisma/client';
import {Prisma} from '@prisma/client';
import {toEnum} from '@domain/@shared/utils';
import {AppointmentId} from '@domain/appointment/entities';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import {PatientId} from '@domain/patient/entities';
import {type RecoveryAction, RecoveryQueue} from '@domain/recovery/entities';
import type {RecoveryWindows} from '@domain/recovery/recovery-windows';
import {
    type RecoveryItem,
    RecoveryRepository,
    type RecoveryScope,
    type RecoverySummary,
} from '@domain/recovery/recovery.repository';
import {PrismaRepository} from '@infrastructure/repository/prisma.repository';
import {PrismaProvider} from '@infrastructure/repository/prisma/prisma.provider';

type ItemRow = {
    patient_id: string;
    appointment_id: string | null;
    attended_by_member_id: string | null;
    reference_at: Date;
    procedure_name: string | null;
    value_cents: number | null;
    patient_name: string;
    patient_phone: string | null;
    patient_email: string | null;
};

type TotalRow = {total: number; value_cents: number};

type Filter = {
    patientId?: PatientId;
    appointmentId?: AppointmentId | null;
    /** Mantém pacientes com contato recente (usado para achar o item ao registrar um contato). */
    includeRecentlyContacted?: boolean;
};

/** Depois destes status, o paciente já voltou (ou vai voltar): sai das filas de falta e retorno. */
const BACK_STATUSES = Prisma.raw(`('SCHEDULED', 'CONFIRMED', 'ARRIVED', 'CALLED', 'IN_PROGRESS', 'COMPLETED')`);

/** Instante UTC como `timestamp` sem fuso, que é como o Prisma grava as datas. */
function utc(instant: Date): Prisma.Sql {
    return Prisma.sql`(${instant.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
}

function scopeOn(column: string, scope: RecoveryScope): Prisma.Sql {
    if (scope === null) return Prisma.empty;

    return Prisma.sql`AND ${Prisma.raw(column)} = ANY(${scope.map((id) => id.toString())}::uuid[])`;
}

/**
 * Filas de recuperação (F10) calculadas em SQL a cada leitura. Usa o índice
 * `appointment(clinic_id, patient_id, status, start_at)` para os "voltou depois?".
 */
@Injectable()
export class RecoveryPrismaRepository extends PrismaRepository implements RecoveryRepository {
    constructor(@Inject(PrismaProvider) prismaProvider: PrismaProvider) {
        super(prismaProvider);
    }

    async list(
        clinicId: ClinicId,
        queue: RecoveryQueue,
        scope: RecoveryScope,
        windows: RecoveryWindows,
        limit: number
    ): Promise<{total: number; valueCents: number; items: RecoveryItem[]}> {
        const filtered = this.filtered(clinicId, queue, scope, windows, {});
        const order =
            queue === RecoveryQueue.UNCONFIRMED
                ? Prisma.sql`ORDER BY i.reference_at ASC`
                : Prisma.sql`ORDER BY i.value_cents DESC NULLS LAST, i.reference_at ASC`;
        const [rows, totals] = await Promise.all([
            this.prisma.$queryRaw<ItemRow[]>`SELECT i.* FROM (${filtered}) i ${order} LIMIT ${limit}`,
            this.prisma.$queryRaw<TotalRow[]>`
                SELECT count(*)::int AS total, coalesce(sum(i.value_cents), 0)::int AS value_cents
                FROM (${filtered}) i
            `,
        ]);
        const [total] = totals;

        return {
            total: total?.total ?? 0,
            valueCents: total?.value_cents ?? 0,
            items: rows.map((row) => toItem(queue, row)),
        };
    }

    async summary(clinicId: ClinicId, scope: RecoveryScope, windows: RecoveryWindows): Promise<RecoverySummary> {
        const queues = Object.values(RecoveryQueue);
        const totals = await Promise.all(
            queues.map(
                (queue) => this.prisma.$queryRaw<TotalRow[]>`
                    SELECT count(*)::int AS total, coalesce(sum(i.value_cents), 0)::int AS value_cents
                    FROM (${this.filtered(clinicId, queue, scope, windows, {})}) i
                `
            )
        );
        const entry = (index: number) => ({
            count: totals[index]?.[0]?.total ?? 0,
            valueCents: totals[index]?.[0]?.value_cents ?? 0,
        });

        return {
            [RecoveryQueue.NO_SHOW]: entry(queues.indexOf(RecoveryQueue.NO_SHOW)),
            [RecoveryQueue.OVERDUE_RETURN]: entry(queues.indexOf(RecoveryQueue.OVERDUE_RETURN)),
            [RecoveryQueue.UNCONFIRMED]: entry(queues.indexOf(RecoveryQueue.UNCONFIRMED)),
        };
    }

    async findItem(
        clinicId: ClinicId,
        queue: RecoveryQueue,
        patientId: PatientId,
        appointmentId: AppointmentId | null,
        windows: RecoveryWindows
    ): Promise<RecoveryItem | null> {
        const filtered = this.filtered(clinicId, queue, null, windows, {
            patientId,
            appointmentId,
            includeRecentlyContacted: true,
        });
        const rows = await this.prisma.$queryRaw<ItemRow[]>`SELECT i.* FROM (${filtered}) i LIMIT 1`;
        const [row] = rows;

        return row === undefined ? null : toItem(queue, row);
    }

    async saveAction(action: RecoveryAction): Promise<void> {
        await this.prisma.recoveryAction.create({
            data: {
                id: action.id.toString(),
                clinicId: action.clinicId.toString(),
                patientId: action.patientId.toString(),
                appointmentId: action.appointmentId?.toString() ?? null,
                queue: toEnum(PrismaClient.RecoveryQueue, action.queue),
                status: toEnum(PrismaClient.RecoveryActionStatus, action.status),
                channel: toEnum(PrismaClient.RecoveryChannel, action.channel),
                note: action.note,
                memberId: action.memberId.toString(),
                createdAt: action.createdAt,
                updatedAt: action.updatedAt,
            },
        });
    }

    /** Itens da fila com nome e contato do paciente, já sem pacientes excluídos ou contatados há pouco. */
    private filtered(
        clinicId: ClinicId,
        queue: RecoveryQueue,
        scope: RecoveryScope,
        windows: RecoveryWindows,
        filter: Filter
    ): Prisma.Sql {
        const clinic = clinicId.toString();
        const patient =
            filter.patientId === undefined
                ? Prisma.empty
                : Prisma.sql`AND q.patient_id = ${filter.patientId.toString()}::uuid`;
        const appointment =
            filter.appointmentId === undefined || filter.appointmentId === null
                ? Prisma.empty
                : Prisma.sql`AND q.appointment_id = ${filter.appointmentId.toString()}::uuid`;
        // Na fila de não confirmadas o contato vale para a consulta; nas outras, para o paciente.
        const recent =
            filter.includeRecentlyContacted === true || queue === RecoveryQueue.UNCONFIRMED
                ? Prisma.empty
                : Prisma.sql`AND NOT EXISTS (
                      SELECT 1 FROM recovery_action r
                      WHERE r.clinic_id = ${clinic}::uuid AND r.patient_id = q.patient_id
                        AND r.created_at >= ${utc(windows.recentActionSince)}
                  )`;

        return Prisma.sql`
            SELECT q.patient_id::text AS patient_id, q.appointment_id::text AS appointment_id,
                   q.attended_by_member_id::text AS attended_by_member_id, q.reference_at, q.procedure_name,
                   q.value_cents, per.name AS patient_name, per.phone AS patient_phone,
                   pt.email::text AS patient_email
            FROM (${this.queueSql(clinic, queue, scope, windows)}) q
            JOIN patient pt ON pt.id = q.patient_id AND pt.deleted_at IS NULL
            JOIN person per ON per.id = pt.id
            WHERE TRUE ${patient} ${appointment} ${recent}
        `;
    }

    private queueSql(clinic: string, queue: RecoveryQueue, scope: RecoveryScope, windows: RecoveryWindows): Prisma.Sql {
        if (queue === RecoveryQueue.NO_SHOW) {
            // A falta mais recente de cada paciente, sem nada marcado ou atendido depois dela.
            return Prisma.sql`
                    SELECT DISTINCT ON (a.patient_id)
                           a.patient_id, a.id AS appointment_id, a.attended_by_member_id, a.start_at AS reference_at,
                           a.procedure_name, a.procedure_price_in_cents AS value_cents
                    FROM appointment a
                    WHERE a.clinic_id = ${clinic}::uuid AND a.deleted_at IS NULL
                      AND a.status IN ('NO_SHOW', 'LEFT')
                      AND a.start_at >= ${utc(windows.noShowSince)} AND a.start_at < ${utc(windows.now)}
                      ${scopeOn('a.attended_by_member_id', scope)}
                      AND NOT EXISTS (
                          SELECT 1 FROM appointment f
                          WHERE f.clinic_id = a.clinic_id AND f.patient_id = a.patient_id AND f.deleted_at IS NULL
                            AND f.status IN ${BACK_STATUSES} AND f.start_at > a.start_at
                      )
                    ORDER BY a.patient_id, a.start_at DESC
                `;
        }

        if (queue === RecoveryQueue.OVERDUE_RETURN) {
            // Último atendimento com retorno vencido, mais as tarefas "agendar retorno" vencidas (F05).
            return Prisma.sql`
                    SELECT DISTINCT ON (o.patient_id) o.*
                    FROM (
                        SELECT a.patient_id, a.id AS appointment_id, a.attended_by_member_id,
                               a.start_at + make_interval(days => pr.return_cycle_days) AS reference_at,
                               a.procedure_name, pr.price_in_cents AS value_cents
                        FROM appointment a
                        JOIN procedure pr ON pr.id = a.procedure_id AND pr.clinic_id = a.clinic_id
                        WHERE a.clinic_id = ${clinic}::uuid AND a.deleted_at IS NULL AND a.status = 'COMPLETED'
                          AND pr.return_cycle_days IS NOT NULL
                          AND a.start_at + make_interval(days => pr.return_cycle_days) < ${utc(windows.startOfToday)}
                          ${scopeOn('a.attended_by_member_id', scope)}
                          AND NOT EXISTS (
                              SELECT 1 FROM appointment f
                              WHERE f.clinic_id = a.clinic_id AND f.patient_id = a.patient_id AND f.deleted_at IS NULL
                                AND f.status IN ${BACK_STATUSES} AND f.start_at > a.start_at
                          )
                        UNION ALL
                        SELECT rt.patient_id, rt.appointment_id, rt.attended_by_member_id,
                               (rt.due_date::timestamp AT TIME ZONE ${windows.timeZone}) AT TIME ZONE 'UTC' AS reference_at,
                               src.procedure_name, src.procedure_price_in_cents AS value_cents
                        FROM reception_task rt
                        LEFT JOIN appointment src ON src.id = rt.appointment_id
                        WHERE rt.clinic_id = ${clinic}::uuid AND rt.kind = 'SCHEDULE_RETURN' AND rt.resolution IS NULL
                          AND rt.due_date < ${windows.today}::date
                          ${scopeOn('rt.attended_by_member_id', scope)}
                          AND NOT EXISTS (
                              SELECT 1 FROM appointment f
                              WHERE f.clinic_id = rt.clinic_id AND f.patient_id = rt.patient_id AND f.deleted_at IS NULL
                                AND f.status IN ${BACK_STATUSES} AND f.created_at > rt.created_at
                          )
                    ) o
                    ORDER BY o.patient_id, o.reference_at ASC
                `;
        }

        return Prisma.sql`
                    SELECT a.patient_id, a.id AS appointment_id, a.attended_by_member_id, a.start_at AS reference_at,
                           a.procedure_name, a.procedure_price_in_cents AS value_cents
                    FROM appointment a
                    WHERE a.clinic_id = ${clinic}::uuid AND a.deleted_at IS NULL AND a.status = 'SCHEDULED'
                      AND a.start_at >= ${utc(windows.now)} AND a.start_at < ${utc(windows.unconfirmedUntil)}
                      ${scopeOn('a.attended_by_member_id', scope)}
                      AND NOT EXISTS (SELECT 1 FROM recovery_action r WHERE r.appointment_id = a.id)
                `;
    }
}

function toItem(queue: RecoveryQueue, row: ItemRow): RecoveryItem {
    return {
        queue,
        patientId: PatientId.from(row.patient_id),
        patientName: row.patient_name,
        patientPhone: row.patient_phone,
        patientEmail: row.patient_email,
        appointmentId: row.appointment_id === null ? null : AppointmentId.from(row.appointment_id),
        attendedByMemberId: row.attended_by_member_id === null ? null : ClinicMemberId.from(row.attended_by_member_id),
        referenceAt: row.reference_at,
        procedureName: row.procedure_name,
        valueCents: row.value_cents,
    };
}
