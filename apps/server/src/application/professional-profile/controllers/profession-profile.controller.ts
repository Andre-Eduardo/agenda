import {Controller, Get} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {entityIdParam} from '@application/@shared/openapi/params';
import {ValidatedParam} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {ProfessionProfileDto} from '@application/professional-profile/dtos';
import {GetMemberProfessionProfileService} from '@application/professional-profile/services';
import {Actor} from '@domain/@shared/actor';
import {ProfessionalPermission} from '@domain/auth';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {listProfessionProfiles} from '@domain/professional-profile/entities';

@ApiTags('Profession profile')
@Controller()
export class ProfessionProfileController {
    constructor(private readonly getMemberProfessionProfileService: GetMemberProfessionProfileService) {}

    @ApiOperation({
        summary: 'Lists the profession profiles (labels, council, documents and defaults per profession)',
        responses: [{status: 200, description: 'Profession profiles', type: ProfessionProfileDto, isArray: true}],
    })
    @Get('profession-profiles')
    listProfessionProfiles(): ProfessionProfileDto[] {
        return listProfessionProfiles().map((profile) => new ProfessionProfileDto(profile));
    }

    @ApiOperation({
        summary: 'Gets the profession profile of a clinic member (medicine when the member is not a professional)',
        parameters: [entityIdParam('Clinic member ID', 'memberId')],
        responses: [{status: 200, description: 'Profession profile', type: ProfessionProfileDto}],
    })
    @Authorize(ProfessionalPermission.VIEW)
    @Get('clinic-members/:memberId/profession-profile')
    getMemberProfessionProfile(
        @RequestActor() actor: Actor,
        @ValidatedParam('memberId', entityId(ClinicMemberId)) memberId: ClinicMemberId
    ): Promise<ProfessionProfileDto> {
        return this.getMemberProfessionProfileService.execute({actor, payload: {memberId}});
    }
}
