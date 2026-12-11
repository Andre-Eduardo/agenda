import {Body, Controller, Get, Header, HttpCode, Post, Query} from '@nestjs/common';
import {ApiCreatedResponse, ApiOkResponse, ApiParam, ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {Authorize, RequestActor} from '@application/@shared/auth';
import {ValidatedParam} from '@application/@shared/validation';
import {
    ListRecoveryDto,
    RecordRecoveryActionDto,
    RecoveryActionDto,
    RecoveryQueueListDto,
    RecoverySummaryDto,
    SendRecoveryMessageDto,
} from '@application/recovery/dtos';
import {RecoveryService} from '@application/recovery/services';
import {Actor} from '@domain/@shared/actor';
import {RecoveryPermission} from '@domain/auth';
import {PatientId} from '@domain/patient/entities';

const patientIdParam = z
    .string()
    .uuid()
    .transform((value) => PatientId.from(value));

@ApiTags('Recovery')
@Controller('recovery')
export class RecoveryController {
    constructor(private readonly recovery: RecoveryService) {}

    @Authorize(RecoveryPermission.VIEW)
    @Get()
    @Header('Cache-Control', 'no-store')
    @ApiOkResponse({type: RecoveryQueueListDto})
    listRecoveryQueue(@RequestActor() actor: Actor, @Query() query: ListRecoveryDto): Promise<RecoveryQueueListDto> {
        return this.recovery.list(actor, query);
    }

    @Authorize(RecoveryPermission.VIEW)
    @Get('summary')
    @Header('Cache-Control', 'no-store')
    @ApiOkResponse({type: RecoverySummaryDto})
    getRecoverySummary(@RequestActor() actor: Actor): Promise<RecoverySummaryDto> {
        return this.recovery.summary(actor);
    }

    @Authorize(RecoveryPermission.MANAGE)
    @Post('actions')
    @ApiCreatedResponse({type: RecoveryActionDto})
    recordRecoveryAction(
        @RequestActor() actor: Actor,
        @Body() payload: RecordRecoveryActionDto
    ): Promise<RecoveryActionDto> {
        return this.recovery.record(actor, payload);
    }

    @Authorize(RecoveryPermission.MANAGE)
    @Post(':patientId/message')
    @HttpCode(200)
    @ApiParam({name: 'patientId', type: String, format: 'uuid'})
    @ApiOkResponse({type: RecoveryActionDto, description: 'Message sent; the contact is recorded.'})
    sendRecoveryMessage(
        @RequestActor() actor: Actor,
        @ValidatedParam('patientId', patientIdParam) patientId: PatientId,
        @Body() payload: SendRecoveryMessageDto
    ): Promise<RecoveryActionDto> {
        return this.recovery.sendMessage(actor, patientId, payload);
    }
}
