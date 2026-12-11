import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {ClinicMemberDirectoryEntryDto} from '@application/clinic-member/dtos';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';

/**
 * Colegas ativos da clínica do ator, para escolher a quem liberar algo (ex.: leitura de um
 * registro sigiloso, F22). Não inclui o vínculo técnico do suporte.
 */
@Injectable()
export class ListClinicMemberDirectoryService implements ApplicationService<void, ClinicMemberDirectoryEntryDto[]> {
    constructor(private readonly clinicMemberRepository: ClinicMemberRepository) {}

    async execute({actor}: Command<void>): Promise<ClinicMemberDirectoryEntryDto[]> {
        const members = await this.clinicMemberRepository.findByClinicId(actor.clinicId);

        return members
            .filter((member) => member.isActive && !member.supportAccess && member.clinicId.equals(actor.clinicId))
            .map((member) => new ClinicMemberDirectoryEntryDto(member));
    }
}
