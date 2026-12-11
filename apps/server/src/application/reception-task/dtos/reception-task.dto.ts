import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {AttendanceOutcomeType} from '@domain/reception-task/attendance-outcome';
import {ReceptionTaskKind, ReceptionTaskResolution} from '@domain/reception-task/entities';
import type {ReceptionTaskView} from '@domain/reception-task/reception-task.repository';

export const attendanceOutcomeSchema = z
    .object({
        type: z.nativeEnum(AttendanceOutcomeType).openapi({
            description: 'RELEASE = nothing to schedule; RETURN = book a return; REFERRAL = arrange a referral',
        }),
        returnInDays: z
            .number()
            .int()
            .min(1)
            .max(365)
            .nullish()
            .openapi({description: 'Required when type is RETURN: book the return within this many days'}),
        referralTo: z
            .string()
            .trim()
            .max(250)
            .nullish()
            .openapi({description: 'Required when type is REFERRAL: specialty or service to refer the patient to'}),
        message: z.string().trim().max(500).nullish().openapi({description: 'Optional note for the reception'}),
    })
    .superRefine((outcome, ctx) => {
        if (outcome.type === AttendanceOutcomeType.RETURN && outcome.returnInDays == null) {
            ctx.addIssue({code: 'custom', path: ['returnInDays'], message: 'Inform in how many days to return.'});
        }

        if (outcome.type === AttendanceOutcomeType.REFERRAL && (outcome.referralTo ?? '').length === 0) {
            ctx.addIssue({code: 'custom', path: ['referralTo'], message: 'Inform where to refer the patient.'});
        }
    })
    .openapi('AttendanceOutcomeInput');

/** Corpo opcional: finalizar sem corpo continua funcionando como antes do F05. */
export class FinishAttendanceDto extends createZodDto(
    z.preprocess(
        (body) => body ?? {},
        z.object({
            outcome: attendanceOutcomeSchema
                .nullish()
                .openapi({description: 'What the reception must do next. Omit to only finish the visit.'}),
        })
    )
) {}

export const listReceptionTasksSchema = z.object({
    status: z.enum(['open', 'resolved']).default('open'),
    dueUntil: z.coerce
        .date()
        .nullish()
        .openapi({description: 'Only tasks due until this date (inclusive) or without a due date'}),
    limit: z.coerce.number().int().min(1).max(200).default(100),
});

export class ListReceptionTasksDto extends createZodDto(listReceptionTasksSchema) {}

@ApiSchema({name: 'ReceptionTask'})
export class ReceptionTaskDto {
    @ApiProperty({format: 'uuid'}) id: string;
    @ApiProperty({enum: ReceptionTaskKind, enumName: 'ReceptionTaskKind'}) kind: ReceptionTaskKind;
    @ApiProperty({format: 'uuid'}) patientId: string;
    @ApiProperty() patientName: string;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) appointmentId: string | null;
    @ApiProperty({type: String, format: 'date-time', nullable: true}) appointmentStartAt: string | null;
    @ApiProperty({type: String, format: 'uuid', nullable: true}) attendedByMemberId: string | null;
    @ApiProperty({type: String, nullable: true}) attendedByName: string | null;
    @ApiProperty({type: String, nullable: true, description: 'Where to refer the patient (REFERRAL)'})
    detail: string | null;

    @ApiProperty({type: String, nullable: true, description: 'Note from the professional'}) note: string | null;
    @ApiProperty({type: String, format: 'date', nullable: true}) dueDate: string | null;
    @ApiProperty({type: Number, nullable: true, description: 'Pending amount (COLLECT_PAYMENT)'})
    amountCents: number | null;

    @ApiProperty({enum: ReceptionTaskResolution, enumName: 'ReceptionTaskResolution', nullable: true})
    resolution: ReceptionTaskResolution | null;

    @ApiProperty({type: String, format: 'date-time', nullable: true}) resolvedAt: string | null;
    @ApiProperty({format: 'date-time'}) createdAt: string;

    constructor({task, patientName, appointmentStartAt}: ReceptionTaskView, attendedByName: string | null) {
        this.id = task.id.toString();
        this.kind = task.kind;
        this.patientId = task.patientId.toString();
        this.patientName = patientName;
        this.appointmentId = task.appointmentId?.toString() ?? null;
        this.appointmentStartAt = appointmentStartAt?.toISOString() ?? null;
        this.attendedByMemberId = task.attendedByMemberId?.toString() ?? null;
        this.attendedByName = attendedByName;
        this.detail = task.detail;
        this.note = task.note;
        this.dueDate = task.dueDate?.toISOString().slice(0, 10) ?? null;
        this.amountCents = task.amountCents;
        this.resolution = task.resolution;
        this.resolvedAt = task.resolvedAt?.toISOString() ?? null;
        this.createdAt = task.createdAt.toISOString();
    }
}

@ApiSchema({name: 'ReceptionTaskList'})
export class ReceptionTaskListDto {
    @ApiProperty({type: ReceptionTaskDto, isArray: true}) items: ReceptionTaskDto[];

    constructor(items: ReceptionTaskDto[]) {
        this.items = items;
    }
}
