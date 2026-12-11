import {Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Post, Req, Res} from '@nestjs/common';
import {ApiNoContentResponse, ApiOkResponse, ApiParam, ApiTags, ApiUnauthorizedResponse} from '@nestjs/swagger';
import type {Request, Response} from 'express';
import {Public} from '@application/@shared/auth';
import {BypassClinicMember} from '@application/@shared/auth/bypass-clinic-member.decorator';
import {RequestActor} from '@application/@shared/auth/request-actor.decorator';
import {ApiOperation} from '@application/@shared/openapi/decorators';
import {RateLimit} from '@application/@shared/rate-limit';
import {ValidatedParam} from '@application/@shared/validation';
import {entityId} from '@application/@shared/validation/schemas';
import {RequestPasswordResetDto, ResetPasswordDto, SignInDto, UserSessionDto} from '@application/auth/dtos';
import {
    ManageSessionsService,
    RefreshSessionService,
    RequestPasswordResetService,
    ResetPasswordService,
    SignInService,
    SignOutService,
} from '@application/auth/services';
import {Actor, UnauthenticatedActor} from '@domain/@shared/actor';
import {UserSessionId} from '@domain/auth/entities/user-session';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {AUTH_COOKIE, CLINIC_MEMBER_COOKIE} from '@infrastructure/auth/auth.module';
import {refreshCookieName} from '@infrastructure/auth/express-context-actions';
import {readSignedCookie} from '@infrastructure/auth/signed-cookie';

@BypassClinicMember()
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(
        private readonly signInService: SignInService,
        private readonly signOutService: SignOutService,
        private readonly requestPasswordResetService: RequestPasswordResetService,
        private readonly resetPasswordService: ResetPasswordService,
        private readonly refreshSessionService: RefreshSessionService,
        private readonly manageSessionsService: ManageSessionsService,
        @Inject(AUTH_COOKIE)
        private readonly authCookie: string,
        @Inject(CLINIC_MEMBER_COOKIE)
        private readonly clinicMemberCookie: string
    ) {}

    @ApiOperation({
        summary: 'Signs in to a user',
        responses: [
            {
                status: 200,
                description: 'User signed in',
                headers: {
                    'Set-Cookie': {
                        description: 'Access and refresh cookies',
                        schema: {type: 'string'},
                    },
                },
            },
        ],
    })
    @Public()
    @RateLimit({name: 'sign-in:ip', limit: 20, windowSeconds: 60, key: 'ip'})
    @HttpCode(HttpStatus.OK)
    @Post('/sign-in')
    async signIn(
        @RequestActor() actor: UnauthenticatedActor,
        @Body() payload: SignInDto,
        @Res({passthrough: true}) response: Response,
        @Req() request: Request
    ): Promise<void> {
        const {token, refresh, clinicMemberId} = await this.signInService.execute({
            actor,
            payload: {...payload, userAgent: request.get('user-agent')?.slice(0, 512) ?? null},
        });

        response.actions.setToken(token);
        response.actions.setRefreshToken(refresh);
        response.actions.setClinicMember(clinicMemberId);
    }

    @Public()
    @Post('/refresh')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiNoContentResponse({description: 'Rotates the refresh cookie and issues a new access cookie'})
    @ApiUnauthorizedResponse({description: 'The refresh cookie is invalid, expired, or has already been used'})
    async refreshSession(
        @RequestActor() actor: UnauthenticatedActor,
        @Req() request: Request,
        @Res({passthrough: true}) response: Response
    ): Promise<void> {
        const value = readSignedCookie(request, refreshCookieName(this.authCookie));
        const clinicMember = readSignedCookie(request, this.clinicMemberCookie);
        const selected = entityId(ClinicMemberId).safeParse(clinicMember);
        const {token, refresh, clinicMemberId} = await this.refreshSessionService.execute({
            actor,
            payload: {value, clinicMemberId: selected.success ? selected.data : null},
        });

        response.actions.setToken(token);
        response.actions.setRefreshToken(refresh);
        response.actions.setClinicMember(clinicMemberId);
    }

    @Get('/sessions')
    @ApiOkResponse({type: UserSessionDto, isArray: true})
    listUserSessions(@RequestActor() actor: Actor): Promise<UserSessionDto[]> {
        return this.manageSessionsService.list(actor);
    }

    @Delete('/sessions/:id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiParam({name: 'id', schema: {type: 'string', format: 'uuid'}})
    @ApiNoContentResponse({description: 'The session is ended if it belongs to the signed-in user'})
    async endUserSession(
        @RequestActor() actor: Actor,
        @ValidatedParam('id', entityId(UserSessionId)) id: UserSessionId,
        @Res({passthrough: true}) response: Response
    ): Promise<void> {
        if (await this.manageSessionsService.end(actor, id)) this.clearCookies(response);
    }

    @ApiOperation({
        summary: 'Signs out a user',
        responses: [
            {
                status: 200,
                description: 'User signed out',
                headers: {
                    'Set-Cookie': {
                        description: 'Expires the authentication token',
                        schema: {type: 'string'},
                    },
                },
            },
        ],
    })
    @HttpCode(HttpStatus.OK)
    @Post('/sign-out')
    async signOut(@RequestActor() actor: Actor, @Res({passthrough: true}) response: Response): Promise<void> {
        await this.signOutService.execute({actor, payload: undefined});

        this.clearCookies(response);
    }

    private clearCookies(response: Response): void {
        response.actions.setToken(null);
        response.actions.setRefreshToken(null);
        response.actions.setClinicMember(null);
    }

    @ApiOperation({
        summary: 'Sends a password reset link to the e-mail, if it belongs to an account',
        responses: [
            {
                status: 204,
                description: 'Request accepted. The answer is the same whether or not the e-mail is registered.',
            },
        ],
    })
    @Public()
    @RateLimit(
        {name: 'password-reset:ip', limit: 10, windowSeconds: 15 * 60, key: 'ip'},
        {name: 'password-reset:email', limit: 3, windowSeconds: 15 * 60, key: {bodyField: 'email'}}
    )
    @HttpCode(HttpStatus.NO_CONTENT)
    @Post('/password-reset/request')
    async requestPasswordReset(
        @RequestActor() actor: UnauthenticatedActor,
        @Body() payload: RequestPasswordResetDto
    ): Promise<void> {
        await this.requestPasswordResetService.execute({actor, payload});
    }

    @ApiOperation({
        summary: 'Sets a new password using the link sent by e-mail',
        responses: [{status: 204, description: 'Password changed'}],
    })
    @Public()
    @RateLimit({name: 'password-reset-confirm:ip', limit: 10, windowSeconds: 15 * 60, key: 'ip'})
    @HttpCode(HttpStatus.NO_CONTENT)
    @Post('/password-reset/confirm')
    async resetPassword(@RequestActor() actor: UnauthenticatedActor, @Body() payload: ResetPasswordDto): Promise<void> {
        await this.resetPasswordService.execute({actor, payload});
    }
}
