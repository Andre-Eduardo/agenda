import {Body, Controller, Get, Header, Post, Query} from '@nestjs/common';
import {ApiTags} from '@nestjs/swagger';
import {Authorize} from '@application/@shared/auth';
import {BypassClinicMember} from '@application/@shared/auth/bypass-clinic-member.decorator';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {
    ClinicMemberDirectoryEntryDto,
    ClinicMemberDto,
    ClinicMemberPermissionsDto,
    CreateClinicMemberAccountDto,
    CreateClinicMemberDto,
    CreateClinicMemberInputDto,
    CreatedClinicMemberAccountDto,
    InviteClinicMemberByEmailDto,
} from '@application/clinic-member/dtos';
import {
    CreateClinicMemberAccountService,
    CreateClinicMemberService,
    GetCurrentClinicMemberPermissionsService,
    GetCurrentClinicMemberService,
    ListClinicMemberDirectoryService,
    ListClinicMembersService,
} from '@application/clinic-member/services';
import {Actor} from '@domain/@shared/actor';
import {ClinicMemberPermission, ProfessionalPermission} from '@domain/auth';
import {ClinicId} from '@domain/clinic/entities';

@ApiTags('ClinicMember')
@Controller('clinic-members')
export class ClinicMemberController {
    constructor(
        private readonly createClinicMemberService: CreateClinicMemberService,
        private readonly listClinicMembersService: ListClinicMembersService,
        private readonly getCurrentClinicMemberService: GetCurrentClinicMemberService,
        private readonly getCurrentClinicMemberPermissionsService: GetCurrentClinicMemberPermissionsService,
        private readonly createClinicMemberAccountService: CreateClinicMemberAccountService,
        private readonly listClinicMemberDirectoryService: ListClinicMemberDirectoryService
    ) {}

    @ApiOperation({
        summary: 'Adds a new member to a clinic',
        responses: [{status: 201, description: 'Member created', type: ClinicMemberDto}],
    })
    @BypassClinicMember()
    @Post()
    createClinicMember(@RequestActor() actor: Actor, @Body() payload: CreateClinicMemberDto): Promise<ClinicMemberDto> {
        return this.createClinicMemberService.execute({actor, payload});
    }

    @ApiOperation({
        summary: "Invites a new member into the current actor's clinic",
        responses: [{status: 201, description: 'Member created', type: ClinicMemberDto}],
    })
    @Authorize(ClinicMemberPermission.CREATE)
    @Post('invite')
    inviteClinicMember(
        @RequestActor() actor: Actor,
        @Body() payload: CreateClinicMemberInputDto
    ): Promise<ClinicMemberDto> {
        return this.createClinicMemberService.execute({
            actor,
            payload: {...payload, clinicId: actor.clinicId.toString()},
        });
    }

    @ApiOperation({
        summary: 'Grants an existing account access to the current clinic by email',
        responses: [{status: 201, description: 'Member created', type: ClinicMemberDto}],
    })
    @Authorize(ClinicMemberPermission.CREATE)
    @Post('invite-by-email')
    inviteClinicMemberByEmail(
        @RequestActor() actor: Actor,
        @Body() payload: InviteClinicMemberByEmailDto
    ): Promise<ClinicMemberDto> {
        return this.createClinicMemberService.execute({
            actor,
            payload: {...payload, clinicId: actor.clinicId.toString()},
        });
    }

    @ApiOperation({
        summary: "Creates a login for a new team member and adds it to the current actor's clinic",
        responses: [{status: 201, description: 'Member created', type: CreatedClinicMemberAccountDto}],
    })
    @Authorize(ClinicMemberPermission.CREATE)
    @Header('Cache-Control', 'no-store')
    @Post('accounts')
    createClinicMemberAccount(
        @RequestActor() actor: Actor,
        @Body() payload: CreateClinicMemberAccountDto
    ): Promise<CreatedClinicMemberAccountDto> {
        return this.createClinicMemberAccountService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Gets the current clinic member (resolved from the authenticated session)',
        responses: [{status: 200, description: 'Current clinic member', type: ClinicMemberDto}],
    })
    @Get('me')
    getCurrentClinicMember(@RequestActor() actor: Actor): Promise<ClinicMemberDto> {
        return this.getCurrentClinicMemberService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'Lists the active colleagues of the current clinic (name and roles only)',
        responses: [{status: 200, description: 'Clinic directory', type: ClinicMemberDirectoryEntryDto, isArray: true}],
    })
    @Authorize(ProfessionalPermission.VIEW)
    @Get('directory')
    listClinicMemberDirectory(@RequestActor() actor: Actor): Promise<ClinicMemberDirectoryEntryDto[]> {
        return this.listClinicMemberDirectoryService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'Gets effective permissions for the current active clinic member (global ones outside a clinic)',
        responses: [{status: 200, description: 'Effective permissions', type: ClinicMemberPermissionsDto}],
    })
    @BypassClinicMember()
    @Get('me/permissions')
    getCurrentClinicMemberPermissions(@RequestActor() actor: Actor): Promise<ClinicMemberPermissionsDto> {
        return this.getCurrentClinicMemberPermissionsService.execute({actor, payload: undefined});
    }

    @ApiOperation({
        summary: 'List members of a clinic',
        responses: [{status: 200, description: 'Members list', type: ClinicMemberDto, isArray: true}],
    })
    @Authorize(ClinicMemberPermission.CREATE)
    @Get()
    listClinicMembers(@RequestActor() actor: Actor, @Query('clinicId') clinicId: string): Promise<ClinicMemberDto[]> {
        return this.listClinicMembersService.execute({
            actor,
            payload: {clinicId: ClinicId.from(clinicId)},
        });
    }
}
