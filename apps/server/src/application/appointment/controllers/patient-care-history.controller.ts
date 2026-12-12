import {Controller, Get} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam} from '@application/@shared/validation';
import {PatientCareHistoryDto, patientCareHistoryParamSchema} from '@application/appointment/dtos';
import {GetPatientCareHistoryService} from '@application/appointment/services';
import {Actor} from '@domain/@shared/actor';
import {AppointmentPermission} from '@domain/auth';
import {PatientId} from '@domain/patient/entities';

@ApiTags('Appointment')
@Controller('patients/:patientId/care-history')
export class PatientCareHistoryController {
    constructor(private readonly getPatientCareHistoryService: GetPatientCareHistoryService) {}

    @ApiOperation({
        summary: "Gets the patient's appointment history, grouped by professional",
        parameters: [entityIdParam('Patient ID', 'patientId')],
        responses: [{status: 200, description: 'Care history', type: PatientCareHistoryDto}],
    })
    @Authorize(AppointmentPermission.VIEW)
    @Get()
    getPatientCareHistory(
        @RequestActor() actor: Actor,
        @ValidatedParam('patientId', patientCareHistoryParamSchema.shape.patientId) patientId: PatientId
    ): Promise<PatientCareHistoryDto> {
        return this.getPatientCareHistoryService.execute({actor, payload: {patientId}});
    }
}
