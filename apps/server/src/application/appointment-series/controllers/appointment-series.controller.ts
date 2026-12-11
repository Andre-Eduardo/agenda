import {Body, Controller, Get, HttpCode, Post} from '@nestjs/common';
import {ApiCreatedResponse, ApiOkResponse, ApiParam, ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {Authorize, RequestActor} from '@application/@shared/auth';
import {ValidatedParam} from '@application/@shared/validation';
import {
    AppointmentSeriesDto,
    AppointmentSeriesPreviewDto,
    CancelAppointmentSeriesDto,
    CreateAppointmentSeriesDto,
    PreviewAppointmentSeriesDto,
} from '@application/appointment-series/dtos';
import {AppointmentSeriesService} from '@application/appointment-series/services';
import {Actor} from '@domain/@shared/actor';
import {AppointmentSeriesId} from '@domain/appointment-series/entities';
import {AppointmentPermission} from '@domain/auth';

const seriesIdParam = z
    .string()
    .uuid()
    .transform((value) => AppointmentSeriesId.from(value));

@ApiTags('Appointment series')
@Controller('appointment-series')
export class AppointmentSeriesController {
    constructor(private readonly series: AppointmentSeriesService) {}

    @Authorize(AppointmentPermission.CREATE)
    @Post('preview')
    @HttpCode(200)
    @ApiOkResponse({
        type: AppointmentSeriesPreviewDto,
        description: 'Dates of the series, each marked as ok, holiday, outside working hours, block or conflict',
    })
    previewAppointmentSeries(
        @RequestActor() actor: Actor,
        @Body() payload: PreviewAppointmentSeriesDto
    ): Promise<AppointmentSeriesPreviewDto> {
        return this.series.preview(actor, payload);
    }

    @Authorize(AppointmentPermission.CREATE)
    @Post()
    @ApiCreatedResponse({
        type: AppointmentSeriesDto,
        description:
            'All sessions created in one transaction. 409 when a session still conflicts, needs confirmation or exceeds the package credits.',
    })
    createAppointmentSeries(
        @RequestActor() actor: Actor,
        @Body() payload: CreateAppointmentSeriesDto
    ): Promise<AppointmentSeriesDto> {
        return this.series.create(actor, payload);
    }

    @Authorize(AppointmentPermission.VIEW)
    @Get(':id')
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiOkResponse({type: AppointmentSeriesDto})
    getAppointmentSeries(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', seriesIdParam) id: AppointmentSeriesId
    ): Promise<AppointmentSeriesDto> {
        return this.series.get(actor, id);
    }

    @Authorize(AppointmentPermission.CANCEL)
    @Post(':id/cancel')
    @HttpCode(200)
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiOkResponse({type: AppointmentSeriesDto, description: 'Cancels this session, this and the next ones, or all'})
    cancelAppointmentSeries(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', seriesIdParam) id: AppointmentSeriesId,
        @Body() payload: CancelAppointmentSeriesDto
    ): Promise<AppointmentSeriesDto> {
        return this.series.cancel(actor, id, payload);
    }
}
