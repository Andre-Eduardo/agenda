import {Body, Controller, Delete, Get, Header, HttpCode, Patch, Post, Query} from '@nestjs/common';
import {ApiCreatedResponse, ApiOkResponse, ApiParam, ApiTags} from '@nestjs/swagger';
import {z} from 'zod';
import {Authorize, RequestActor} from '@application/@shared/auth';
import {ValidatedParam} from '@application/@shared/validation';
import {
    CreateWaitlistEntryDto,
    ListWaitlistDto,
    SendWaitlistOffersDto,
    UpdateWaitlistEntryDto,
    WaitlistEntryDto,
    WaitlistEntryListDto,
    WaitlistOfferDto,
    WaitlistOfferResultListDto,
    WaitlistOpeningListDto,
} from '@application/waitlist/dtos';
import {WaitlistOfferService, WaitlistService} from '@application/waitlist/services';
import {Actor} from '@domain/@shared/actor';
import {WaitlistPermission} from '@domain/auth';
import {WaitlistEntryId, WaitlistOfferId} from '@domain/waitlist/entities';

const entryIdParam = z
    .string()
    .uuid()
    .transform((value) => WaitlistEntryId.from(value));
const offerIdParam = z
    .string()
    .uuid()
    .transform((value) => WaitlistOfferId.from(value));

@ApiTags('Waitlist')
@Controller('waitlist')
export class WaitlistController {
    constructor(
        private readonly waitlist: WaitlistService,
        private readonly offers: WaitlistOfferService
    ) {}

    @Authorize(WaitlistPermission.VIEW)
    @Get()
    @Header('Cache-Control', 'no-store')
    @ApiOkResponse({type: WaitlistEntryListDto})
    listWaitlist(@RequestActor() actor: Actor, @Query() query: ListWaitlistDto): Promise<WaitlistEntryListDto> {
        return this.waitlist.list(actor, query);
    }

    @Authorize(WaitlistPermission.MANAGE)
    @Post()
    @ApiCreatedResponse({type: WaitlistEntryDto})
    createWaitlistEntry(
        @RequestActor() actor: Actor,
        @Body() payload: CreateWaitlistEntryDto
    ): Promise<WaitlistEntryDto> {
        return this.waitlist.create(actor, payload);
    }

    @Authorize(WaitlistPermission.VIEW)
    @Get('openings')
    @Header('Cache-Control', 'no-store')
    @ApiOkResponse({type: WaitlistOpeningListDto, description: 'Slots freed by cancellations, with matching patients'})
    listWaitlistOpenings(@RequestActor() actor: Actor): Promise<WaitlistOpeningListDto> {
        return this.waitlist.openings(actor);
    }

    @Authorize(WaitlistPermission.MANAGE)
    @Post('offers')
    @HttpCode(200)
    @ApiOkResponse({
        type: WaitlistOfferResultListDto,
        description: 'One result per entry: the offer or why it was skipped',
    })
    sendWaitlistOffers(
        @RequestActor() actor: Actor,
        @Body() payload: SendWaitlistOffersDto
    ): Promise<WaitlistOfferResultListDto> {
        return this.waitlist.sendOffers(actor, payload);
    }

    @Authorize(WaitlistPermission.MANAGE)
    @Post('offers/:id/accept')
    @HttpCode(200)
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiOkResponse({type: WaitlistOfferDto, description: 'Books the slot for the patient and expires the other offers'})
    acceptWaitlistOffer(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', offerIdParam) id: WaitlistOfferId
    ): Promise<WaitlistOfferDto> {
        return this.offers.accept(actor, id);
    }

    @Authorize(WaitlistPermission.MANAGE)
    @Post('offers/:id/decline')
    @HttpCode(200)
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiOkResponse({type: WaitlistOfferDto})
    declineWaitlistOffer(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', offerIdParam) id: WaitlistOfferId
    ): Promise<WaitlistOfferDto> {
        return this.offers.decline(actor, id);
    }

    @Authorize(WaitlistPermission.MANAGE)
    @Patch(':id')
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiOkResponse({type: WaitlistEntryDto})
    updateWaitlistEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', entryIdParam) id: WaitlistEntryId,
        @Body() payload: UpdateWaitlistEntryDto
    ): Promise<WaitlistEntryDto> {
        return this.waitlist.update(actor, id, payload);
    }

    @Authorize(WaitlistPermission.MANAGE)
    @Delete(':id')
    @ApiParam({name: 'id', type: String, format: 'uuid'})
    @ApiOkResponse({type: WaitlistEntryDto, description: 'Removes the patient from the waitlist'})
    removeWaitlistEntry(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', entryIdParam) id: WaitlistEntryId
    ): Promise<WaitlistEntryDto> {
        return this.waitlist.remove(actor, id);
    }
}
