import {Controller, Get, Header} from '@nestjs/common';
import {ApiOkResponse, ApiTags} from '@nestjs/swagger';
import {Authorize, RequestActor} from '@application/@shared/auth';
import {TodayDashboardDto} from '@application/dashboard/dtos';
import {TodayDashboardService} from '@application/dashboard/services';
import {Actor} from '@domain/@shared/actor';
import {AppointmentPermission} from '@domain/auth';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
    constructor(private readonly today: TodayDashboardService) {}

    @Authorize(AppointmentPermission.VIEW)
    @Get('today')
    @Header('Cache-Control', 'no-store')
    @ApiOkResponse({
        type: TodayDashboardDto,
        description: 'What to do now, by role. Blocks the user cannot see come as null.',
    })
    getTodayDashboard(@RequestActor() actor: Actor): Promise<TodayDashboardDto> {
        return this.today.get(actor);
    }
}
