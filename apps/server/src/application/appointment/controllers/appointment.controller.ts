import {Body, Controller, Delete, Get, HttpCode, Patch, Post, Put, Query} from '@nestjs/common';
import {ApiQuery, ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam, ZodValidationPipe} from '@application/@shared/validation';
import {
    AppointmentDto,
    CheckinAppointmentResultDto,
    AppointmentFollowUpDto,
    followUpRecordIdSchema,
    AppointmentStatusTransitionDto,
    CancelAppointmentInputDto,
    CreateAppointmentDto,
    MoveAppointmentGroupDto,
    PaginatedAppointmentsDto,
    PaginatedOperationalAppointmentsDto,
    SearchAppointmentsDto,
    SearchOperationalAppointmentsDto,
    UpdateAppointmentInputDto,
    callAppointmentSchema,
    cancelAppointmentSchema,
    checkinAppointmentSchema,
    completeAppointmentSchema,
    confirmAppointmentSchema,
    getAppointmentSchema,
    noShowAppointmentSchema,
    searchAppointmentsSchema,
    searchOperationalAppointmentsSchema,
    updateAppointmentSchema,
} from '@application/appointment/dtos';
import {
    AppointmentFollowUpService,
    CallAppointmentService,
    CancelAppointmentService,
    CheckinAppointmentService,
    CompleteAppointmentService,
    ConfirmAppointmentService,
    CreateAppointmentService,
    DeleteAppointmentService,
    GetAppointmentService,
    ListAppointmentStatusTransitionsService,
    MarkNoShowAppointmentService,
    SearchAppointmentsService,
    UpdateAppointmentService,
} from '@application/appointment/services';
import {ClinicMemberDto} from '@application/clinic-member/dtos';
import {ListManageableAgendasService} from '@application/professional-agenda-access/services';
import {Actor} from '@domain/@shared/actor';
import {AppointmentId} from '@domain/appointment/entities';
import {AppointmentPermission} from '@domain/auth';
import {RecordId} from '@domain/record/entities';

@ApiTags('Appointment')
@Controller('appointments')
export class AppointmentController {
    constructor(
        private readonly createAppointmentService: CreateAppointmentService,
        private readonly getAppointmentService: GetAppointmentService,
        private readonly listAppointmentStatusTransitionsService: ListAppointmentStatusTransitionsService,
        private readonly searchAppointmentsService: SearchAppointmentsService,
        private readonly updateAppointmentService: UpdateAppointmentService,
        private readonly cancelAppointmentService: CancelAppointmentService,
        private readonly deleteAppointmentService: DeleteAppointmentService,
        private readonly checkinAppointmentService: CheckinAppointmentService,
        private readonly callAppointmentService: CallAppointmentService,
        private readonly confirmAppointmentService: ConfirmAppointmentService,
        private readonly completeAppointmentService: CompleteAppointmentService,
        private readonly markNoShowAppointmentService: MarkNoShowAppointmentService,
        private readonly listManageableAgendasService: ListManageableAgendasService,
        private readonly appointmentFollowUps: AppointmentFollowUpService
    ) {}

    @ApiOperation({
        summary: 'Creates a new appointment',
        responses: [{status: 201, description: 'Appointment created', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.CREATE)
    @Post()
    createAppointment(@RequestActor() actor: Actor, @Body() payload: CreateAppointmentDto): Promise<AppointmentDto> {
        return this.createAppointmentService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Lists and searches appointments',
        responses: [{status: 200, description: 'Appointments list', type: PaginatedAppointmentsDto}],
    })
    @ApiQuery({name: 'page', required: false, schema: {type: 'integer', minimum: 1}})
    @Authorize(AppointmentPermission.VIEW)
    @Get()
    searchAppointments(
        @RequestActor() actor: Actor,
        @Query(new ZodValidationPipe(searchAppointmentsSchema)) query: SearchAppointmentsDto
    ): Promise<PaginatedAppointmentsDto> {
        return this.searchAppointmentsService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Lists appointments with operational fields for the dashboard',
        responses: [{status: 200, description: 'Operational appointments', type: PaginatedOperationalAppointmentsDto}],
    })
    @Authorize(AppointmentPermission.VIEW)
    @Get('operational')
    searchOperationalAppointments(
        @RequestActor() actor: Actor,
        @Query(new ZodValidationPipe(searchOperationalAppointmentsSchema)) query: SearchOperationalAppointmentsDto
    ): Promise<PaginatedOperationalAppointmentsDto> {
        return this.searchAppointmentsService.searchOperational({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Lists the agendas (clinic members) the current actor can create appointments for',
        responses: [{status: 200, description: 'Manageable agendas', type: ClinicMemberDto, isArray: true}],
    })
    @Authorize(AppointmentPermission.CREATE)
    @Get('manageable-professionals')
    listManageableProfessionals(@RequestActor() actor: Actor): Promise<ClinicMemberDto[]> {
        return this.listManageableAgendasService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'Lists follow-up appointments originating from a clinical record',
        parameters: [entityIdParam('Source record ID', 'recordId')],
        responses: [{status: 200, description: 'Follow-up appointments', type: [AppointmentFollowUpDto]}],
    })
    @Authorize(AppointmentPermission.VIEW)
    @Get('follow-ups/:recordId')
    listAppointmentFollowUps(
        @RequestActor() actor: Actor,
        @ValidatedParam('recordId', followUpRecordIdSchema) recordId: RecordId
    ): Promise<AppointmentFollowUpDto[]> {
        return this.appointmentFollowUps.list(actor, recordId);
    }

    @ApiOperation({
        summary: 'Gets an appointment by ID',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment found', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.VIEW)
    @Get(':id')
    getAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', getAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentDto> {
        return this.getAppointmentService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Lists the status transition history of an appointment',
        parameters: [entityIdParam('Appointment ID')],
        responses: [
            {status: 200, description: 'Status transitions', type: AppointmentStatusTransitionDto, isArray: true},
        ],
    })
    @Authorize(AppointmentPermission.VIEW)
    @Get(':id/status-transitions')
    listStatusTransitions(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', getAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentStatusTransitionDto[]> {
        return this.listAppointmentStatusTransitionsService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Updates an appointment',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment updated', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.UPDATE)
    @Put(':id')
    updateAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', updateAppointmentSchema.shape.id) id: AppointmentId,
        @Body() payload: UpdateAppointmentInputDto
    ): Promise<AppointmentDto> {
        return this.updateAppointmentService.execute({actor, payload: {id, ...payload}});
    }

    @ApiOperation({
        summary: 'Moves all appointments in a group in one transaction',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 204, description: 'Appointment group moved'}],
    })
    @Authorize(AppointmentPermission.UPDATE)
    @Patch(':id/group')
    @HttpCode(204)
    moveAppointmentGroup(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', updateAppointmentSchema.shape.id) id: AppointmentId,
        @Body() payload: MoveAppointmentGroupDto
    ): Promise<void> {
        return this.updateAppointmentService.moveGroup({actor, payload: {id, ...payload}});
    }

    @ApiOperation({
        summary: 'Cancels an appointment',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment cancelled', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.CANCEL)
    @Patch(':id/cancel')
    cancelAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', cancelAppointmentSchema.shape.id) id: AppointmentId,
        @Body() payload: CancelAppointmentInputDto
    ): Promise<AppointmentDto> {
        return this.cancelAppointmentService.execute({actor, payload: {id, ...payload}});
    }

    @ApiOperation({
        summary: 'Checks in a patient at the reception (SCHEDULED/CONFIRMED → ARRIVED)',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Patient checked in', type: CheckinAppointmentResultDto}],
    })
    @Authorize(AppointmentPermission.CHECKIN)
    @Patch(':id/checkin')
    checkinAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', checkinAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<CheckinAppointmentResultDto> {
        return this.checkinAppointmentService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Starts an appointment using the legacy reception flow (ARRIVED → IN_PROGRESS)',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Patient called', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.CALL)
    @Patch(':id/call')
    callAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', callAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentDto> {
        return this.callAppointmentService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Starts care for a checked-in appointment (ARRIVED → IN_PROGRESS)',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Care started', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.START)
    @Patch(':id/start')
    startAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', callAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentDto> {
        return this.callAppointmentService.start({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Confirms an appointment (SCHEDULED → CONFIRMED)',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment confirmed', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.UPDATE)
    @Patch(':id/confirm')
    confirmAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', confirmAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentDto> {
        return this.confirmAppointmentService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Completes an appointment (IN_PROGRESS → COMPLETED)',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment completed', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.UPDATE)
    @Patch(':id/complete')
    completeAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', completeAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentDto> {
        return this.completeAppointmentService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Marks an appointment as no-show (SCHEDULED/CONFIRMED → NO_SHOW)',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment marked as no-show', type: AppointmentDto}],
    })
    @Authorize(AppointmentPermission.UPDATE)
    @Patch(':id/no-show')
    markNoShowAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', noShowAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<AppointmentDto> {
        return this.markNoShowAppointmentService.execute({actor, payload: {id}});
    }

    @ApiOperation({
        summary: 'Deletes an appointment',
        parameters: [entityIdParam('Appointment ID')],
        responses: [{status: 200, description: 'Appointment deleted'}],
    })
    @Authorize(AppointmentPermission.DELETE)
    @Delete(':id')
    async deleteAppointment(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', getAppointmentSchema.shape.id) id: AppointmentId
    ): Promise<void> {
        await this.deleteAppointmentService.execute({actor, payload: {id}});
    }
}
