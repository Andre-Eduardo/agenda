import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import type {ClinicHoliday} from '@domain/holiday/entities';
import {type HolidayOccurrence, HolidaySource} from '@domain/holiday/national-holidays';

export const localDate = z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be YYYY-MM-DD')
    .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Invalid date');

const MAX_RANGE_DAYS = 400;

export const listHolidaysSchema = z
    .object({
        from: localDate.openapi({description: 'First local date (YYYY-MM-DD, inclusive)'}),
        to: localDate.openapi({description: 'Last local date (YYYY-MM-DD, inclusive)'}),
    })
    .superRefine(({from, to}, ctx) => {
        const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;

        if (days < 0 || days > MAX_RANGE_DAYS) {
            ctx.addIssue({code: 'custom', path: ['to'], message: `Use a range of up to ${MAX_RANGE_DAYS} days.`});
        }
    });

export class ListHolidaysDto extends createZodDto(listHolidaysSchema) {}

export const createClinicHolidaySchema = z.object({
    date: localDate.openapi({description: 'Local date (YYYY-MM-DD)'}),
    name: z.string().trim().min(1).max(120),
    blocksAgenda: z
        .boolean()
        .default(true)
        .openapi({description: 'When false, the holiday only shows on the agenda without warning on booking'}),
});

export class CreateClinicHolidayDto extends createZodDto(createClinicHolidaySchema) {}

@ApiSchema({name: 'Holiday'})
export class HolidayDto {
    @ApiProperty({
        type: String,
        format: 'uuid',
        nullable: true,
        description: 'Set for holidays registered by the clinic',
    })
    id: string | null;

    @ApiProperty({format: 'date'}) date: string;
    @ApiProperty() name: string;
    @ApiProperty({enum: HolidaySource, enumName: 'HolidaySource'}) source: HolidaySource;
    @ApiProperty({description: 'Booking on this date asks for confirmation'}) blocksAgenda: boolean;

    constructor(holiday: HolidayOccurrence & {id?: string | null}) {
        this.id = holiday.id ?? null;
        this.date = holiday.date;
        this.name = holiday.name;
        this.source = holiday.source;
        this.blocksAgenda = holiday.blocksAgenda;
    }

    static fromClinicHoliday(holiday: ClinicHoliday): HolidayDto {
        return new HolidayDto({
            id: holiday.id.toString(),
            date: holiday.date,
            name: holiday.name,
            source: HolidaySource.CLINIC,
            blocksAgenda: holiday.blocksAgenda,
        });
    }
}
