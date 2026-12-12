import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {entityId} from '@application/@shared/validation/schemas';
import {AppointmentStatus, AppointmentType} from '@domain/appointment/entities';
import type {Appointment} from '@domain/appointment/entities';
import {PatientId} from '@domain/patient/entities';
import {ProfessionKind} from '@domain/professional-profile/entities';

export const patientCareHistoryParamSchema = z.object({
    patientId: entityId(PatientId),
});

export type GetPatientCareHistoryDto = {patientId: PatientId};

/**
 * Uma consulta no histórico do paciente: quando, com quem, o quê e em que situação. Não traz a
 * observação da consulta nem o motivo do cancelamento, que podem ter texto clínico.
 */
@ApiSchema({name: 'PatientCareHistoryAppointment'})
export class PatientCareHistoryAppointmentDto {
    @ApiProperty({format: 'uuid'})
    id: string;

    @ApiProperty({format: 'date-time'})
    startAt: string;

    @ApiProperty({format: 'date-time'})
    endAt: string;

    @ApiProperty({enum: AppointmentStatus, enumName: 'PatientCareHistoryAppointmentStatus'})
    status: AppointmentStatus;

    @ApiProperty({enum: AppointmentType, enumName: 'PatientCareHistoryAppointmentType'})
    type: AppointmentType;

    @ApiProperty({type: String, nullable: true, description: 'Procedure name, as scheduled'})
    procedureName: string | null;

    @ApiProperty({format: 'uuid', description: 'Clinic member who attends'})
    attendedByMemberId: string;

    @ApiProperty({type: String, nullable: true})
    attendedByName: string | null;

    @ApiProperty({type: String, format: 'uuid', nullable: true, description: 'Session series (F18)'})
    seriesId: string | null;

    @ApiProperty({type: 'integer', nullable: true, description: 'Position in the series, from 1'})
    seriesIndex: number | null;

    @ApiProperty({type: 'integer', nullable: true, description: 'Sessions planned in the series'})
    seriesTotal: number | null;

    @ApiProperty({
        type: 'integer',
        nullable: true,
        description:
            'Evolutions linked to this appointment (existence only). Null when the reader cannot see the clinical record.',
    })
    recordCount: number | null;

    constructor(
        appointment: Appointment,
        extra: {attendedByName: string | null; seriesTotal: number | null; recordCount: number | null}
    ) {
        this.id = appointment.id.toString();
        this.startAt = appointment.startAt.toISOString();
        this.endAt = appointment.endAt.toISOString();
        this.status = appointment.status;
        this.type = appointment.type;
        this.procedureName = appointment.procedure?.name ?? null;
        this.attendedByMemberId = appointment.attendedByMemberId.toString();
        this.attendedByName = extra.attendedByName;
        this.seriesId = appointment.seriesId?.toString() ?? null;
        this.seriesIndex = appointment.seriesIndex;
        this.seriesTotal = extra.seriesTotal;
        this.recordCount = extra.recordCount;
    }
}

/** Um acompanhamento do paciente: tudo o que ele fez com um mesmo profissional. */
@ApiSchema({name: 'PatientCareHistoryProfessional'})
export class PatientCareHistoryProfessionalDto {
    @ApiProperty({format: 'uuid'})
    memberId: string;

    @ApiProperty({type: String, nullable: true})
    name: string | null;

    @ApiProperty({enum: ProfessionKind, enumName: 'ProfessionKind', nullable: true})
    professionKind: ProfessionKind | null;

    @ApiProperty({type: String, nullable: true})
    specialty: string | null;

    @ApiProperty({type: 'integer', description: 'All appointments with this professional'})
    totalCount: number;

    @ApiProperty({type: 'integer'})
    completedCount: number;

    @ApiProperty({type: 'integer', description: 'No-show or left without being seen'})
    missedCount: number;

    @ApiProperty({type: 'integer'})
    canceledCount: number;

    @ApiProperty({type: 'integer', description: 'Scheduled from now on'})
    upcomingCount: number;

    @ApiProperty({type: String, format: 'date-time', nullable: true, description: 'First appointment held'})
    firstAt: string | null;

    @ApiProperty({type: String, format: 'date-time', nullable: true, description: 'Last appointment held'})
    lastAt: string | null;

    @ApiProperty({type: String, format: 'date-time', nullable: true, description: 'Next scheduled appointment'})
    nextAt: string | null;

    constructor(props: PatientCareHistoryProfessionalDto) {
        this.memberId = props.memberId;
        this.name = props.name;
        this.professionKind = props.professionKind;
        this.specialty = props.specialty;
        this.totalCount = props.totalCount;
        this.completedCount = props.completedCount;
        this.missedCount = props.missedCount;
        this.canceledCount = props.canceledCount;
        this.upcomingCount = props.upcomingCount;
        this.firstAt = props.firstAt;
        this.lastAt = props.lastAt;
        this.nextAt = props.nextAt;
    }
}

@ApiSchema({name: 'PatientCareHistory'})
export class PatientCareHistoryDto {
    @ApiProperty({type: () => [PatientCareHistoryProfessionalDto], description: 'One entry per professional'})
    professionals: PatientCareHistoryProfessionalDto[];

    @ApiProperty({type: () => [PatientCareHistoryAppointmentDto], description: 'Newest first'})
    appointments: PatientCareHistoryAppointmentDto[];

    @ApiProperty({type: 'integer', description: 'All appointments of the patient; the list may be capped'})
    totalCount: number;

    constructor(
        professionals: PatientCareHistoryProfessionalDto[],
        appointments: PatientCareHistoryAppointmentDto[],
        totalCount: number
    ) {
        this.professionals = professionals;
        this.appointments = appointments;
        this.totalCount = totalCount;
    }
}
