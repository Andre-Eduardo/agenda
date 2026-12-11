import {Controller, Get, Header, HttpCode, Post, Query} from '@nestjs/common';
import {ApiOkResponse, ApiParam, ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {Authorize, RequestActor} from '@application/@shared/auth';
import {ValidatedParam} from '@application/@shared/validation';
import {ListReceptionTasksDto, ReceptionTaskDto, ReceptionTaskListDto} from '@application/reception-task/dtos';
import {ReceptionTaskService} from '@application/reception-task/services';
import {Actor} from '@domain/@shared/actor';
import {ReceptionTaskPermission} from '@domain/auth';
import {ReceptionTaskId} from '@domain/reception-task/entities';

const taskIdParam = z
    .string()
    .uuid()
    .transform((value) => ReceptionTaskId.from(value));

@ApiTags('Reception tasks')
@Controller('reception-tasks')
export class ReceptionTaskController {
    constructor(private readonly tasks: ReceptionTaskService) {}

    @Authorize(ReceptionTaskPermission.VIEW)
    @Get()
    @Header('Cache-Control', 'no-store')
    @ApiOkResponse({type: ReceptionTaskListDto})
    listReceptionTasks(
        @RequestActor() actor: Actor,
        @Query() query: ListReceptionTasksDto
    ): Promise<ReceptionTaskListDto> {
        return this.tasks.list(actor, query);
    }

    @Authorize(ReceptionTaskPermission.UPDATE)
    @Post(':id/done')
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @HttpCode(200)
    @ApiOkResponse({type: ReceptionTaskDto, description: 'Task done. Completing a done task changes nothing.'})
    completeReceptionTask(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', taskIdParam) id: ReceptionTaskId
    ): Promise<ReceptionTaskDto> {
        return this.tasks.complete(actor, id);
    }

    @Authorize(ReceptionTaskPermission.UPDATE)
    @Post(':id/cancel')
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @HttpCode(200)
    @ApiOkResponse({type: ReceptionTaskDto})
    cancelReceptionTask(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', taskIdParam) id: ReceptionTaskId
    ): Promise<ReceptionTaskDto> {
        return this.tasks.cancel(actor, id);
    }
}
