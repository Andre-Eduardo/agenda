import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {ProfessionProfileDto} from '@application/professional-profile/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import {getProfessionProfile, ProfessionKind} from '@domain/professional-profile/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';

export type GetMemberProfessionProfileDto = {memberId: ClinicMemberId};

/**
 * Perfil da profissão de um membro da clínica. Membro sem cadastro de profissional recebe o
 * perfil de medicina, que é o comportamento atual do sistema.
 */
@Injectable()
export class GetMemberProfessionProfileService implements ApplicationService<
    GetMemberProfessionProfileDto,
    ProfessionProfileDto
> {
    constructor(
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly professionalRepository: ProfessionalRepository
    ) {}

    async execute({actor, payload}: Command<GetMemberProfessionProfileDto>): Promise<ProfessionProfileDto> {
        const member = await this.clinicMemberRepository.findById(payload.memberId);

        if (member === null || actor.clinicId === null || !member.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException('clinic_member.not_found', payload.memberId.toString());
        }

        const professional = await this.professionalRepository.findByClinicMemberId(member.id);
        const kind = professional?.professionKind ?? ProfessionKind.MEDICINE;

        return new ProfessionProfileDto(getProfessionProfile(kind));
    }
}
