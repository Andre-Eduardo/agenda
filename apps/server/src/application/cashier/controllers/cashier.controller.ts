import {Body, Controller, Get, Post, Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {
    CashierDto,
    CloseCashierDto,
    CurrentCashierDto,
    ListCashiersDto,
    OpenCashierDto,
    PaginatedCashiersDto,
    ReconcileCashierDto,
    ReinforceCashierDto,
    WithdrawCashierDto,
} from '@application/cashier/dtos';
import {
    CloseCashierService,
    GetCashierService,
    GetCurrentCashierService,
    ListCashiersService,
    OpenCashierService,
    ReconcileCashierService,
    ReinforceCashierService,
    WithdrawCashierService,
} from '@application/cashier/services';
import {Actor} from '@domain/@shared/actor';
import {CashierPermission} from '@domain/auth';
import {CashierId} from '@domain/cashier/entities';

const cashierIdSchema = entityId(CashierId);

@ApiTags('Cashier')
@Controller('cashiers')
export class CashierController {
    constructor(
        private readonly openCashierService: OpenCashierService,
        private readonly getCurrentCashierService: GetCurrentCashierService,
        private readonly getCashierService: GetCashierService,
        private readonly listCashiersService: ListCashiersService,
        private readonly reinforceCashierService: ReinforceCashierService,
        private readonly withdrawCashierService: WithdrawCashierService,
        private readonly closeCashierService: CloseCashierService,
        private readonly reconcileCashierService: ReconcileCashierService
    ) {}

    @ApiOperation({
        summary: 'Gets the open cash register shift of the current member',
        responses: [{status: 200, description: 'Current shift', type: CurrentCashierDto}],
    })
    @Authorize(CashierPermission.VIEW)
    @Get('current')
    getCurrentCashier(@RequestActor() actor: Actor): Promise<CurrentCashierDto> {
        return this.getCurrentCashierService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'Lists cash register shifts of the clinic (newest first)',
        responses: [{status: 200, description: 'Shifts', type: PaginatedCashiersDto}],
    })
    @Authorize(CashierPermission.VIEW)
    @Get()
    listCashiers(@RequestActor() actor: Actor, @Query() query: ListCashiersDto): Promise<PaginatedCashiersDto> {
        return this.listCashiersService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Opens a cash register shift for the current member',
        responses: [
            {status: 201, description: 'Shift opened', type: CashierDto},
            {status: 409, description: 'The member already has an open shift'},
        ],
    })
    @Authorize(CashierPermission.OPERATE)
    @Post()
    openCashier(@RequestActor() actor: Actor, @Body() payload: OpenCashierDto): Promise<CashierDto> {
        return this.openCashierService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Gets a cash register shift with totals and movements',
        parameters: [entityIdParam('Cashier ID', 'cashierId')],
        responses: [{status: 200, description: 'Shift', type: CashierDto}],
    })
    @Authorize(CashierPermission.VIEW)
    @Get(':cashierId')
    getCashier(
        @RequestActor() actor: Actor,
        @ValidatedParam('cashierId', cashierIdSchema) cashierId: CashierId
    ): Promise<CashierDto> {
        return this.getCashierService.execute({actor, payload: {id: cashierId}});
    }

    @ApiOperation({
        summary: 'Adds money to the drawer (reinforcement)',
        parameters: [entityIdParam('Cashier ID', 'cashierId')],
        responses: [{status: 201, description: 'Shift', type: CashierDto}],
    })
    @Authorize(CashierPermission.OPERATE)
    @Post(':cashierId/reinforcements')
    reinforceCashier(
        @RequestActor() actor: Actor,
        @ValidatedParam('cashierId', cashierIdSchema) cashierId: CashierId,
        @Body() payload: ReinforceCashierDto
    ): Promise<CashierDto> {
        return this.reinforceCashierService.execute({actor, payload: {...payload, id: cashierId}});
    }

    @ApiOperation({
        summary: 'Takes money out of the drawer (withdrawal), optionally into another account',
        parameters: [entityIdParam('Cashier ID', 'cashierId')],
        responses: [
            {status: 201, description: 'Shift', type: CashierDto},
            {status: 409, description: 'Not enough cash in the drawer'},
        ],
    })
    @Authorize(CashierPermission.OPERATE)
    @Post(':cashierId/withdrawals')
    withdrawCashier(
        @RequestActor() actor: Actor,
        @ValidatedParam('cashierId', cashierIdSchema) cashierId: CashierId,
        @Body() payload: WithdrawCashierDto
    ): Promise<CashierDto> {
        return this.withdrawCashierService.execute({actor, payload: {...payload, id: cashierId}});
    }

    @ApiOperation({
        summary: 'Closes the shift declaring the amount counted per payment method',
        parameters: [entityIdParam('Cashier ID', 'cashierId')],
        responses: [{status: 201, description: 'Shift closed', type: CashierDto}],
    })
    @Authorize(CashierPermission.OPERATE)
    @Post(':cashierId/close')
    closeCashier(
        @RequestActor() actor: Actor,
        @ValidatedParam('cashierId', cashierIdSchema) cashierId: CashierId,
        @Body() payload: CloseCashierDto
    ): Promise<CashierDto> {
        return this.closeCashierService.execute({actor, payload: {...payload, id: cashierId}});
    }

    @ApiOperation({
        summary: 'Reconciles a closed shift; a note is required when there is a difference',
        parameters: [entityIdParam('Cashier ID', 'cashierId')],
        responses: [{status: 201, description: 'Shift reconciled', type: CashierDto}],
    })
    @Authorize(CashierPermission.RECONCILE)
    @Post(':cashierId/reconcile')
    reconcileCashier(
        @RequestActor() actor: Actor,
        @ValidatedParam('cashierId', cashierIdSchema) cashierId: CashierId,
        @Body() payload: ReconcileCashierDto
    ): Promise<CashierDto> {
        return this.reconcileCashierService.execute({actor, payload: {...payload, id: cashierId}});
    }
}
