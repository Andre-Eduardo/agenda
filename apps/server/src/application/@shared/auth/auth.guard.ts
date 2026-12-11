import {CanActivate, ExecutionContext, Injectable} from '@nestjs/common';
import {Reflector} from '@nestjs/core';
import {Request} from 'express';
import {AUTHORIZE_KEY} from '@application/@shared/auth/authorize.decorator';
import {BYPASS_CLINIC_MEMBER} from '@application/@shared/auth/bypass-clinic-member.decorator';
import {IS_PUBLIC_KEY} from '@application/@shared/auth/public.decorator';
import {auditResourceId} from '@application/audit/audit-resource-id';
import {AccessDeniedException, AccessDeniedReason, UnauthenticatedException} from '@domain/@shared/exceptions';
import {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {canAccessAllClinics, GlobalRole, Permission} from '@domain/auth';
import {Authorizer} from '@domain/auth/authorizer';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMember, ClinicMemberId} from '@domain/clinic-member/entities';
import {Token, TokenClinicMember, TokenProvider, TokenScope} from '@domain/user/token';
import {UserRepository} from '@domain/user/user.repository';
import {readSignedCookie} from '@infrastructure/auth/signed-cookie';

/** Métodos que não alteram nada: os únicos que o suporte (só leitura) usa dentro de uma clínica. */
const READ_ONLY_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class AuthGuard implements CanActivate {
    constructor(
        private readonly authCookie: string,
        private readonly clinicMemberCookie: string,
        private readonly tokenProvider: TokenProvider,
        private readonly authorizer: Authorizer,
        private readonly reflector: Reflector,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly sessions: UserSessionRepository,
        private readonly auditLogRepository?: AuditLogRepository,
        private readonly userRepository?: UserRepository
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (isPublic) {
            return true;
        }

        const request = context.switchToHttp().getRequest<Request>();
        const token = this.getTokenFromRequest(request);

        if (token === null) {
            throw new UnauthenticatedException('Token not found or malformed.');
        }

        if (!token.scope.includes(TokenScope.AUTH)) {
            throw new UnauthenticatedException('Token does not have the required scope.');
        }

        if (!(await this.tokenProvider.validate(token))) {
            throw new UnauthenticatedException('Invalid token.');
        }

        if (token.sessionId === undefined || !(await this.sessions.isActive(token.userId, token.sessionId))) {
            throw new UnauthenticatedException('Session is expired or revoked.');
        }

        const clinicMemberId = this.getClinicMemberFromRequest(request);
        const shouldBypassClinicMember = this.reflector.getAllAndOverride<boolean>(BYPASS_CLINIC_MEMBER, [
            context.getHandler(),
            context.getClass(),
        ]);

        let matchingMember: TokenClinicMember | null =
            clinicMemberId === null
                ? null
                : (token.clinicMembers.find((m) => m.clinicMemberId.equals(clinicMemberId)) ?? null);

        const member = clinicMemberId === null ? null : await this.clinicMemberRepository.findById(clinicMemberId);

        // A support access never goes in the token: the user enters it explicitly (audited) and it
        // only holds while their global role still reaches every clinic.
        if (member?.supportAccess === true) {
            matchingMember = await this.resolveSupportAccess(token, member);
        }

        if (!shouldBypassClinicMember && matchingMember === null) {
            throw new AccessDeniedException(
                'Token does not have access to the requested clinic member.',
                AccessDeniedReason.NOT_ALLOWED
            );
        }

        if (matchingMember !== null) {
            if (
                member === null ||
                !member.isActive ||
                !member.userId.equals(token.userId) ||
                !member.clinicId.equals(matchingMember.clinicId)
            ) {
                throw new AccessDeniedException(
                    'Clinic membership is no longer active.',
                    AccessDeniedReason.NOT_ALLOWED
                );
            }
        }

        request.actor = {
            ...request.actor,
            userId: token.userId,
            sessionId: token.sessionId,
            clinicId: matchingMember?.clinicId ?? null,
            clinicMemberId: matchingMember?.clinicMemberId ?? null,
        };

        if (
            !shouldBypassClinicMember &&
            matchingMember !== null &&
            member?.supportAccess === true &&
            !READ_ONLY_METHODS.has(request.method) &&
            (await this.globalRoleOf(token)) === GlobalRole.SUPPORT
        ) {
            await this.auditDenied(context, request, token, matchingMember);

            throw new AccessDeniedException(
                'Support access is read-only.',
                AccessDeniedReason.INSUFFICIENT_PERMISSIONS
            );
        }

        const permissions = this.reflector.get<Permission[] | undefined>(AUTHORIZE_KEY, context.getHandler());

        if (permissions === undefined) {
            return true;
        }

        for (const permission of permissions) {
            if (await this.authorizer.validate(clinicMemberId, token.userId, permission)) {
                return true;
            }
        }

        if (matchingMember !== null) {
            await this.auditDenied(context, request, token, matchingMember);
        }

        throw new AccessDeniedException(
            `The user "${token.userId}" does not have the required permissions: [${permissions.join(', ')}]`,
            await this.authorizer.denialReason(clinicMemberId, token.userId, permissions)
        );
    }

    private async resolveSupportAccess(token: Token, member: ClinicMember): Promise<TokenClinicMember | null> {
        if (!member.userId.equals(token.userId)) return null;

        const role = await this.globalRoleOf(token);

        if (role === null || !canAccessAllClinics(role)) return null;

        return {clinicMemberId: member.id, clinicId: member.clinicId};
    }

    private async globalRoleOf(token: Token): Promise<GlobalRole | null> {
        const user = (await this.userRepository?.findById(token.userId)) ?? null;

        return user?.globalRole ?? null;
    }

    private async auditDenied(
        context: ExecutionContext,
        request: Request,
        token: Token,
        matchingMember: TokenClinicMember
    ): Promise<void> {
        await this.auditLogRepository?.append({
            clinicId: matchingMember.clinicId.toString(),
            actorUserId: token.userId.toString(),
            actorMemberId: matchingMember.clinicMemberId.toString(),
            resource: context.getClass().name,
            resourceId: auditResourceId(request.params),
            action: `${request.method}:${context.getHandler().name}`,
            result: 'DENIED',
            statusCode: 403,
            ip: request.actor.ip,
        });
    }

    private getTokenFromRequest(request: Request): Token | null {
        const cookie = readSignedCookie(request, this.authCookie);

        if (!cookie) {
            return null;
        }

        try {
            return this.tokenProvider.parse(cookie);
        } catch {
            return null;
        }
    }

    private getClinicMemberFromRequest(request: Request): ClinicMemberId | null {
        const cookie = readSignedCookie(request, this.clinicMemberCookie);

        if (!cookie) {
            return null;
        }

        try {
            return ClinicMemberId.from(cookie);
        } catch {
            return null;
        }
    }
}
