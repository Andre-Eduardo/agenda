import {Body, Controller, Get, Patch, Post, Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {
    CashFlowDto,
    CreateFinancialCategoryDto,
    CreateFinancialEntryDto,
    FinancialCategoryDto,
    FinancialEntryDto,
    GetCashFlowDto,
    ListFinancialEntriesDto,
    PaginatedFinancialEntriesDto,
    RefundFinancialEntryDto,
    SettleFinancialEntryDto,
    UpdateFinancialCategoryDto,
    UpdateFinancialEntryDto,
} from '@application/financial-entry/dtos';
import {
    CancelFinancialEntryService,
    CreateFinancialCategoryService,
    CreateFinancialEntryService,
    GetCashFlowService,
    GetFinancialEntryService,
    ListFinancialCategoriesService,
    ListFinancialEntriesService,
    RefundFinancialEntryService,
    SettleFinancialEntryService,
    UpdateFinancialCategoryService,
    UpdateFinancialEntryService,
} from '@application/financial-entry/services';
import {Actor} from '@domain/@shared/actor';
import {FinancialEntryPermission, FinancialReportPermission} from '@domain/auth';
import {FinancialCategoryId, FinancialEntryId} from '@domain/financial-entry/entities';

const entryIdSchema = entityId(FinancialEntryId);
const categoryIdSchema = entityId(FinancialCategoryId);

@ApiTags('Financial Entry')
@Controller('financial-entries')
export class FinancialEntryController {
    constructor(
        private readonly listFinancialEntriesService: ListFinancialEntriesService,
        private readonly getFinancialEntryService: GetFinancialEntryService,
        private readonly createFinancialEntryService: CreateFinancialEntryService,
        private readonly updateFinancialEntryService: UpdateFinancialEntryService,
        private readonly settleFinancialEntryService: SettleFinancialEntryService,
        private readonly refundFinancialEntryService: RefundFinancialEntryService,
        private readonly cancelFinancialEntryService: CancelFinancialEntryService
    ) {}

    @ApiOperation({
        summary: 'Lists payables and receivables by due date',
        responses: [{status: 200, description: 'Entries', type: PaginatedFinancialEntriesDto}],
    })
    @Authorize(FinancialEntryPermission.VIEW)
    @Get()
    listFinancialEntries(
        @RequestActor() actor: Actor,
        @Query() query: ListFinancialEntriesDto
    ): Promise<PaginatedFinancialEntriesDto> {
        return this.listFinancialEntriesService.execute({actor, payload: query});
    }

    @ApiOperation({
        summary: 'Creates an expense or income, optionally in installments or monthly',
        responses: [{status: 201, description: 'Entries created (one per installment)', type: [FinancialEntryDto]}],
    })
    @Authorize(FinancialEntryPermission.MANAGE)
    @Post()
    createFinancialEntry(
        @RequestActor() actor: Actor,
        @Body() payload: CreateFinancialEntryDto
    ): Promise<FinancialEntryDto[]> {
        return this.createFinancialEntryService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Gets an entry with its movements',
        parameters: [entityIdParam('Entry ID', 'entryId')],
        responses: [{status: 200, description: 'Entry', type: FinancialEntryDto}],
    })
    @Authorize(FinancialEntryPermission.VIEW)
    @Get(':entryId')
    getFinancialEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('entryId', entryIdSchema) entryId: FinancialEntryId
    ): Promise<FinancialEntryDto> {
        return this.getFinancialEntryService.execute({actor, payload: {id: entryId}});
    }

    @ApiOperation({
        summary: 'Edits a manual entry',
        parameters: [entityIdParam('Entry ID', 'entryId')],
        responses: [{status: 200, description: 'Entry', type: FinancialEntryDto}],
    })
    @Authorize(FinancialEntryPermission.MANAGE)
    @Patch(':entryId')
    updateFinancialEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('entryId', entryIdSchema) entryId: FinancialEntryId,
        @Body() payload: UpdateFinancialEntryDto
    ): Promise<FinancialEntryDto> {
        return this.updateFinancialEntryService.execute({actor, payload: {...payload, id: entryId}});
    }

    @ApiOperation({
        summary: 'Receives (receivable) or pays (payable) an entry',
        parameters: [entityIdParam('Entry ID', 'entryId')],
        responses: [{status: 201, description: 'Entry', type: FinancialEntryDto}],
    })
    @Authorize(FinancialEntryPermission.SETTLE)
    @Post(':entryId/settle')
    settleFinancialEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('entryId', entryIdSchema) entryId: FinancialEntryId,
        @Body() payload: SettleFinancialEntryDto
    ): Promise<FinancialEntryDto> {
        return this.settleFinancialEntryService.execute({actor, payload: {...payload, id: entryId}});
    }

    @ApiOperation({
        summary: 'Refunds everything settled on a non-appointment entry',
        parameters: [entityIdParam('Entry ID', 'entryId')],
        responses: [{status: 201, description: 'Entry', type: FinancialEntryDto}],
    })
    @Authorize(FinancialEntryPermission.MANAGE)
    @Post(':entryId/refund')
    refundFinancialEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('entryId', entryIdSchema) entryId: FinancialEntryId,
        @Body() payload: RefundFinancialEntryDto
    ): Promise<FinancialEntryDto> {
        return this.refundFinancialEntryService.execute({actor, payload: {...payload, id: entryId}});
    }

    @ApiOperation({
        summary: 'Cancels a manual entry that has no movement',
        parameters: [entityIdParam('Entry ID', 'entryId')],
        responses: [{status: 201, description: 'Entry', type: FinancialEntryDto}],
    })
    @Authorize(FinancialEntryPermission.MANAGE)
    @Post(':entryId/cancel')
    cancelFinancialEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('entryId', entryIdSchema) entryId: FinancialEntryId
    ): Promise<FinancialEntryDto> {
        return this.cancelFinancialEntryService.execute({actor, payload: {id: entryId}});
    }
}

@ApiTags('Financial Entry')
@Controller('financial-categories')
export class FinancialCategoryController {
    constructor(
        private readonly listFinancialCategoriesService: ListFinancialCategoriesService,
        private readonly createFinancialCategoryService: CreateFinancialCategoryService,
        private readonly updateFinancialCategoryService: UpdateFinancialCategoryService
    ) {}

    @ApiOperation({
        summary: 'Lists income and expense categories (creates the default ones the first time)',
        responses: [{status: 200, description: 'Categories', type: [FinancialCategoryDto]}],
    })
    @Authorize(FinancialEntryPermission.VIEW)
    @Get()
    listFinancialCategories(@RequestActor() actor: Actor): Promise<FinancialCategoryDto[]> {
        return this.listFinancialCategoriesService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'Creates a category',
        responses: [{status: 201, description: 'Category', type: FinancialCategoryDto}],
    })
    @Authorize(FinancialEntryPermission.MANAGE)
    @Post()
    createFinancialCategory(
        @RequestActor() actor: Actor,
        @Body() payload: CreateFinancialCategoryDto
    ): Promise<FinancialCategoryDto> {
        return this.createFinancialCategoryService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Renames or deactivates a category',
        parameters: [entityIdParam('Category ID', 'categoryId')],
        responses: [{status: 200, description: 'Category', type: FinancialCategoryDto}],
    })
    @Authorize(FinancialEntryPermission.MANAGE)
    @Patch(':categoryId')
    updateFinancialCategory(
        @RequestActor() actor: Actor,
        @ValidatedParam('categoryId', categoryIdSchema) categoryId: FinancialCategoryId,
        @Body() payload: UpdateFinancialCategoryDto
    ): Promise<FinancialCategoryDto> {
        return this.updateFinancialCategoryService.execute({actor, payload: {...payload, id: categoryId}});
    }
}

@ApiTags('Financial Entry')
@Controller('cash-flow')
export class CashFlowController {
    constructor(private readonly getCashFlowService: GetCashFlowService) {}

    @ApiOperation({
        summary: 'Cash flow: realized movements and forecast of open entries and card receivables',
        responses: [{status: 200, description: 'Cash flow', type: CashFlowDto}],
    })
    @Authorize(FinancialReportPermission.VIEW)
    @Get()
    getCashFlow(@RequestActor() actor: Actor, @Query() query: GetCashFlowDto): Promise<CashFlowDto> {
        return this.getCashFlowService.execute({actor, payload: query});
    }
}
