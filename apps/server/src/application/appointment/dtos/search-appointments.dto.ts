import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {pagination} from '@application/@shared/validation/schemas';

const appointmentSearchSchema = pagination(['createdAt', 'updatedAt', 'startAt'] as const).extend({
    term: z.string().optional().openapi({description: 'Search term to filter appointments by note'}),
    dateFrom: z.coerce.date().optional().openapi({description: 'Earliest appointment start to include'}),
    dateTo: z.coerce.date().optional().openapi({description: 'Latest appointment start to include'}),
});

export const searchAppointmentsSchema = appointmentSearchSchema.extend({
    page: z.coerce.number().int().positive().optional(),
});

export class SearchAppointmentsDto extends createZodDto(searchAppointmentsSchema) {}

export const searchOperationalAppointmentsSchema = appointmentSearchSchema.omit({term: true});

export class SearchOperationalAppointmentsDto extends createZodDto(searchOperationalAppointmentsSchema) {}
