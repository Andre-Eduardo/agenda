import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {ClinicMemberDto, CreateClinicMemberDto, InviteClinicMemberByEmailDto} from '@application/clinic-member/dtos';
import {
    AccessDeniedException,
    AccessDeniedReason,
    PreconditionException,
    ResourceNotFoundException,
} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {GlobalRole} from '@domain/auth';
import {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicLicense, SeatDecision} from '@domain/clinic-license/entities';
import {countProfessionalSeats, occupiesProfessionalSeat} from '@domain/clinic-license/services';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMember, ClinicMemberId, ClinicMemberRole} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {ClinicId} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {UserId} from '@domain/user/entities';
import {UserRepository} from '@domain/user/user.repository';

type CreateClinicMembership = CreateClinicMemberDto | (InviteClinicMemberByEmailDto & {clinicId: string});

export const SOLO_ACCOUNT_HAS_NO_TEAM =
    'A solo account has a single member. Switch it to a clinic account to add a team.';

@Injectable()
export class CreateClinicMemberService implements ApplicationService<CreateClinicMembership, ClinicMemberDto> {
    constructor(
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly clinicRepository: ClinicRepository,
        private readonly clinicLicenseRepository: ClinicLicenseRepository,
        private readonly userRepository: UserRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<CreateClinicMembership>): Promise<ClinicMemberDto> {
        const clinicId = ClinicId.from(payload.clinicId);

        await this.clinicMemberRepository.lockForClinicChange(clinicId);

        const clinic = await this.clinicRepository.findById(clinicId);

        if (clinic === null) throw new ResourceNotFoundException('clinic.not_found', payload.clinicId);

        const members = await this.clinicMemberRepository.findByClinicId(clinicId);

        // Conta SOLO é de uma pessoa só: equipe exige passar a conta para CLINIC.
        if (clinic.isSolo() && members.some((member) => !member.supportAccess && member.deletedAt === null)) {
            throw new AccessDeniedException(SOLO_ACCOUNT_HAS_NO_TEAM, AccessDeniedReason.MODULE_NOT_ENABLED);
        }

        if (members.length === 0) {
            if (
                clinic.createdByUserId === null ||
                !clinic.createdByUserId.equals(actor.userId) ||
                !('userId' in payload) ||
                payload.userId !== actor.userId.toString()
            ) {
                throw new AccessDeniedException(
                    'Only the clinic creator can create its first member.',
                    AccessDeniedReason.NOT_ALLOWED
                );
            }
        } else {
            if (actor.clinicMemberId === null || actor.clinicId === null) {
                throw new AccessDeniedException('Clinic manager required.', AccessDeniedReason.NOT_ALLOWED);
            }

            assertEntityBelongsToClinic(clinicId, actor.clinicId);
            const currentMember = await this.clinicMemberRepository.findById(actor.clinicMemberId);

            if (
                currentMember === null ||
                !currentMember.isActive ||
                currentMember.supportAccess ||
                !currentMember.userId.equals(actor.userId) ||
                !currentMember.clinicId.equals(clinicId) ||
                !currentMember.roles.some((role) => role === ClinicMemberRole.OWNER || role === ClinicMemberRole.ADMIN)
            ) {
                throw new AccessDeniedException('Clinic manager required.', AccessDeniedReason.NOT_ALLOWED);
            }

            if (
                payload.roles.includes(ClinicMemberRole.OWNER) &&
                !currentMember.roles.includes(ClinicMemberRole.OWNER)
            ) {
                throw new AccessDeniedException('clinic_team.owner_role_forbidden', AccessDeniedReason.NOT_ALLOWED);
            }
        }

        const user =
            'userId' in payload
                ? await this.userRepository.findById(UserId.from(payload.userId))
                : await this.userRepository.findByEmail(payload.email);

        if (
            user === null ||
            (members.length > 0 &&
                (user.globalRole === GlobalRole.SUPPORT || user.globalRole === GlobalRole.SUPER_ADMIN))
        ) {
            throw new ResourceNotFoundException('clinic_team.account_not_found');
        }

        if (members.some((member) => member.userId.equals(user.id))) {
            throw new PreconditionException('clinic_team.already_member');
        }

        const member = ClinicMember.create({
            clinicId,
            userId: user.id,
            roles: payload.roles,
            displayName: payload.displayName ?? ('email' in payload ? user.name : null),
            color: payload.color ?? null,
            isActive: true,
            invitedByMemberId: actor.clinicMemberId ? ClinicMemberId.from(actor.clinicMemberId.toString()) : null,
        });

        await this.reserveProfessionalSeat(actor, member, members, payload.acceptExtraCharge);
        await this.clinicMemberRepository.save(member);
        this.eventDispatcher.dispatch(actor, member);

        return new ClinicMemberDto(member);
    }

    private async reserveProfessionalSeat(
        actor: Command<CreateClinicMemberDto>['actor'],
        member: ClinicMember,
        members: ClinicMember[],
        acceptExtraCharge: boolean
    ): Promise<void> {
        if (!occupiesProfessionalSeat(member)) return;

        const license =
            (await this.clinicLicenseRepository.findByClinicId(member.clinicId)) ??
            ClinicLicense.create({clinicId: member.clinicId});
        const decision = license.reserveProfessionalSeat(countProfessionalSeats(members), {acceptExtraCharge});

        if (decision === SeatDecision.EXTRA_CHARGE) {
            await this.clinicLicenseRepository.save(license);
            this.eventDispatcher.dispatch({...actor, clinicId: member.clinicId}, license);
        }
    }
}
