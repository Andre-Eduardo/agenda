import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Post, Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {
    CardFeeRuleDto,
    CardReceivableDto,
    CreateCardFeeRuleDto,
    ListCardReceivablesDto,
    PaginatedCardReceivablesDto,
    SettleCardReceivablesDto,
    UpdateCardFeeRuleDto,
} from '@application/financial-account/dtos';
import {
    CreateCardFeeRuleService,
    DeleteCardFeeRuleService,
    ListCardFeeRulesService,
    ListCardReceivablesService,
    SettleCardReceivablesService,
    UpdateCardFeeRuleService,
} from '@application/financial-account/services';
import {Actor} from '@domain/@shared/actor';
import {FinancialAccountPermission} from '@domain/auth';
import {CardFeeRuleId} from '@domain/financial-entry/entities';

const ruleIdSchema = entityId(CardFeeRuleId);

@ApiTags('Financial Account')
@Controller('card-fee-rules')
export class CardFeeRuleController {
    constructor(
        private readonly listCardFeeRulesService: ListCardFeeRulesService,
        private readonly createCardFeeRuleService: CreateCardFeeRuleService,
        private readonly updateCardFeeRuleService: UpdateCardFeeRuleService,
        private readonly deleteCardFeeRuleService: DeleteCardFeeRuleService
    ) {}

    @ApiOperation({
        summary: 'Lists the card acquirer fees per card machine, method and installments',
        responses: [{status: 200, description: 'Fee rules', type: [CardFeeRuleDto]}],
    })
    @Authorize(FinancialAccountPermission.VIEW)
    @Get()
    listCardFeeRules(@RequestActor() actor: Actor): Promise<CardFeeRuleDto[]> {
        return this.listCardFeeRulesService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'Creates a card acquirer fee',
        responses: [{status: 201, description: 'Fee rule', type: CardFeeRuleDto}],
    })
    @Authorize(FinancialAccountPermission.MANAGE)
    @Post()
    createCardFeeRule(@RequestActor() actor: Actor, @Body() payload: CreateCardFeeRuleDto): Promise<CardFeeRuleDto> {
        return this.createCardFeeRuleService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Changes a card acquirer fee (future receipts only)',
        parameters: [entityIdParam('Fee rule ID', 'ruleId')],
        responses: [{status: 200, description: 'Fee rule', type: CardFeeRuleDto}],
    })
    @Authorize(FinancialAccountPermission.MANAGE)
    @Patch(':ruleId')
    updateCardFeeRule(
        @RequestActor() actor: Actor,
        @ValidatedParam('ruleId', ruleIdSchema) ruleId: CardFeeRuleId,
        @Body() payload: UpdateCardFeeRuleDto
    ): Promise<CardFeeRuleDto> {
        return this.updateCardFeeRuleService.execute({actor, payload: {...payload, id: ruleId}});
    }

    @ApiOperation({
        summary: 'Removes a card acquirer fee',
        parameters: [entityIdParam('Fee rule ID', 'ruleId')],
        responses: [{status: 204, description: 'Removed'}],
    })
    @Authorize(FinancialAccountPermission.MANAGE)
    @HttpCode(HttpStatus.NO_CONTENT)
    @Delete(':ruleId')
    deleteCardFeeRule(
        @RequestActor() actor: Actor,
        @ValidatedParam('ruleId', ruleIdSchema) ruleId: CardFeeRuleId
    ): Promise<void> {
        return this.deleteCardFeeRuleService.execute({actor, payload: {id: ruleId}});
    }
}

@ApiTags('Financial Account')
@Controller('card-receivables')
export class CardReceivableController {
    constructor(
        private readonly listCardReceivablesService: ListCardReceivablesService,
        private readonly settleCardReceivablesService: SettleCardReceivablesService
    ) {}

    @ApiOperation({
        summary: 'Lists card installments the acquirer will deposit, by expected date',
        responses: [{status: 200, description: 'Card receivables', type: PaginatedCardReceivablesDto}],
    })
    @Authorize(FinancialAccountPermission.VIEW)
    @Get()
    listCardReceivables(
        @RequestActor() actor: Actor,
        @Query() query: ListCardReceivablesDto
    ): Promise<PaginatedCardReceivablesDto> {
        return this.listCardReceivablesService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Marks card installments as deposited, moving the net amount into the bank account',
        responses: [{status: 201, description: 'Settled receivables', type: [CardReceivableDto]}],
    })
    @Authorize(FinancialAccountPermission.MANAGE)
    @Post('settle')
    settleCardReceivables(
        @RequestActor() actor: Actor,
        @Body() payload: SettleCardReceivablesDto
    ): Promise<CardReceivableDto[]> {
        return this.settleCardReceivablesService.execute({actor, payload});
    }
}
