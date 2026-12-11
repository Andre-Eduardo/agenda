import {Body, Controller, Delete, Get, HttpCode, Post, Query} from '@nestjs/common';
import {ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiParam, ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {Authorize, RequestActor} from '@application/@shared/auth';
import {ValidatedParam} from '@application/@shared/validation';
import {CreateClinicHolidayDto, HolidayDto, ListHolidaysDto} from '@application/holiday/dtos';
import {ClinicHolidayService} from '@application/holiday/services';
import {Actor} from '@domain/@shared/actor';
import {AppointmentPermission, ClinicPermission} from '@domain/auth';
import {ClinicHolidayId} from '@domain/holiday/entities';

const holidayIdParam = z
    .string()
    .uuid()
    .transform((value) => ClinicHolidayId.from(value));

@ApiTags('Holidays')
@Controller('holidays')
export class HolidayController {
    constructor(private readonly holidays: ClinicHolidayService) {}

    @Authorize(AppointmentPermission.VIEW)
    @Get()
    @ApiOkResponse({type: [HolidayDto], description: 'National holidays plus the ones registered by the clinic'})
    listHolidays(@RequestActor() actor: Actor, @Query() query: ListHolidaysDto): Promise<HolidayDto[]> {
        return this.holidays.list(actor, query);
    }

    @Authorize(ClinicPermission.UPDATE)
    @Post()
    @ApiCreatedResponse({type: HolidayDto})
    createClinicHoliday(@RequestActor() actor: Actor, @Body() payload: CreateClinicHolidayDto): Promise<HolidayDto> {
        return this.holidays.create(actor, payload);
    }

    @Authorize(ClinicPermission.UPDATE)
    @Delete(':id')
    @HttpCode(204)
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiNoContentResponse({description: 'Holiday removed'})
    async deleteClinicHoliday(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', holidayIdParam) id: ClinicHolidayId
    ): Promise<void> {
        await this.holidays.delete(actor, id);
    }
}
