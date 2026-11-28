import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Post, Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {
    ClosePayoutDto,
    CreatePayoutRuleDto,
    ListPayoutRulesDto,
    ListPayoutsDto,
    PayoutPreviewDto,
    PayoutRuleDto,
    PreviewPayoutDto,
    ProfessionalPayoutDto,
    UpdatePayoutRuleDto,
} from '@application/payout/dtos';
import {
    CancelPayoutService,
    ClosePayoutService,
    CreatePayoutRuleService,
    DeletePayoutRuleService,
    GetPayoutService,
    ListPayoutRulesService,
    ListPayoutsService,
    PreviewPayoutService,
    UpdatePayoutRuleService,
} from '@application/payout/services';
import {Actor} from '@domain/@shared/actor';
import {PayoutPermission} from '@domain/auth';
import {PayoutRuleId, ProfessionalPayoutId} from '@domain/payout/entities';

const ruleIdSchema = entityId(PayoutRuleId);
const payoutIdSchema = entityId(ProfessionalPayoutId);

@ApiTags('Payout')
@Controller('payout-rules')
export class PayoutRuleController {
    constructor(
        private readonly listPayoutRulesService: ListPayoutRulesService,
        private readonly createPayoutRuleService: CreatePayoutRuleService,
        private readonly updatePayoutRuleService: UpdatePayoutRuleService,
        private readonly deletePayoutRuleService: DeletePayoutRuleService
    ) {}

    @ApiOperation({
        summary: 'Lists payout rules (default and per procedure or insurance plan)',
        responses: [{status: 200, description: 'Rules', type: [PayoutRuleDto]}],
    })
    @Authorize(PayoutPermission.MANAGE)
    @Get()
    listPayoutRules(@RequestActor() actor: Actor, @Query() query: ListPayoutRulesDto): Promise<PayoutRuleDto[]> {
        return this.listPayoutRulesService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Creates a payout rule for a member',
        responses: [{status: 201, description: 'Rule', type: PayoutRuleDto}],
    })
    @Authorize(PayoutPermission.MANAGE)
    @Post()
    createPayoutRule(@RequestActor() actor: Actor, @Body() payload: CreatePayoutRuleDto): Promise<PayoutRuleDto> {
        return this.createPayoutRuleService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Changes a payout rule (months already closed keep their values)',
        parameters: [entityIdParam('Rule ID', 'ruleId')],
        responses: [{status: 200, description: 'Rule', type: PayoutRuleDto}],
    })
    @Authorize(PayoutPermission.MANAGE)
    @Patch(':ruleId')
    updatePayoutRule(
        @RequestActor() actor: Actor,
        @ValidatedParam('ruleId', ruleIdSchema) ruleId: PayoutRuleId,
        @Body() payload: UpdatePayoutRuleDto
    ): Promise<PayoutRuleDto> {
        return this.updatePayoutRuleService.execute({actor, payload: {...payload, id: ruleId}});
    }

    @ApiOperation({
        summary: 'Removes a payout rule',
        parameters: [entityIdParam('Rule ID', 'ruleId')],
        responses: [{status: 204, description: 'Removed'}],
    })
    @Authorize(PayoutPermission.MANAGE)
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(':ruleId')
    deletePayoutRule(
        @RequestActor() actor: Actor,
        @ValidatedParam('ruleId', ruleIdSchema) ruleId: PayoutRuleId
    ): Promise<void> {
        return this.deletePayoutRuleService.execute({actor, payload: {id: ruleId}});
    }
}

@ApiTags('Payout')
@Controller('payouts')
export class PayoutController {
    constructor(
        private readonly previewPayoutService: PreviewPayoutService,
        private readonly closePayoutService: ClosePayoutService,
        private readonly listPayoutsService: ListPayoutsService,
        private readonly getPayoutService: GetPayoutService,
        private readonly cancelPayoutService: CancelPayoutService
    ) {}

    @ApiOperation({
        summary: "Previews a member's payout for a month (a professional sees only their own)",
        responses: [{status: 200, description: 'Preview', type: PayoutPreviewDto}],
    })
    @Authorize(PayoutPermission.VIEW)
    @Get('preview')
    previewPayout(@RequestActor() actor: Actor, @Query() query: PreviewPayoutDto): Promise<PayoutPreviewDto> {
        return this.previewPayoutService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Lists closed payouts (a professional sees only their own)',
        responses: [{status: 200, description: 'Payouts', type: [ProfessionalPayoutDto]}],
    })
    @Authorize(PayoutPermission.VIEW)
    @Get()
    listPayouts(@RequestActor() actor: Actor, @Query() query: ListPayoutsDto): Promise<ProfessionalPayoutDto[]> {
        return this.listPayoutsService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: "Closes a member's payout for a finished month and creates the payable entry",
        responses: [
            {status: 201, description: 'Payout closed', type: ProfessionalPayoutDto},
            {status: 409, description: 'Month not over or already closed'},
        ],
    })
    @Authorize(PayoutPermission.MANAGE)
    @Post()
    closePayout(@RequestActor() actor: Actor, @Body() payload: ClosePayoutDto): Promise<ProfessionalPayoutDto> {
        return this.closePayoutService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Gets a closed payout with its items',
        parameters: [entityIdParam('Payout ID', 'payoutId')],
        responses: [{status: 200, description: 'Payout', type: ProfessionalPayoutDto}],
    })
    @Authorize(PayoutPermission.VIEW)
    @Get(':payoutId')
    getPayout(
        @RequestActor() actor: Actor,
        @ValidatedParam('payoutId', payoutIdSchema) payoutId: ProfessionalPayoutId
    ): Promise<ProfessionalPayoutDto> {
        return this.getPayoutService.execute({actor, payload: {id: payoutId}});
    }

    @ApiOperation({
        summary: 'Cancels a closed payout that has not been paid yet',
        parameters: [entityIdParam('Payout ID', 'payoutId')],
        responses: [{status: 201, description: 'Payout', type: ProfessionalPayoutDto}],
    })
    @Authorize(PayoutPermission.MANAGE)
    @Post(':payoutId/cancel')
    cancelPayout(
        @RequestActor() actor: Actor,
        @ValidatedParam('payoutId', payoutIdSchema) payoutId: ProfessionalPayoutId
    ): Promise<ProfessionalPayoutDto> {
        return this.cancelPayoutService.execute({actor, payload: {id: payoutId}});
    }
}
