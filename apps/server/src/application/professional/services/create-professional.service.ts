import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {CreateProfessionalDto, ProfessionalDto} from '@application/professional/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberRole} from '@domain/clinic-member/entities';
import {EventDispatcher} from '@domain/event';
import {inferSpecialtyGroup} from '@domain/form-template/entities';
import {getProfessionProfile, inferProfessionKind} from '@domain/professional-profile/entities';
import {Professional} from '@domain/professional/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';

@Injectable()
export class CreateProfessionalService implements ApplicationService<CreateProfessionalDto, ProfessionalDto> {
    constructor(
        private readonly professionalRepository: ProfessionalRepository,
        private readonly clinicMemberRepository: ClinicMemberRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor, payload}: Command<CreateProfessionalDto>): Promise<ProfessionalDto> {
        const member = await this.clinicMemberRepository.findById(payload.clinicMemberId);

        if (member === null) {
            throw new ResourceNotFoundException('clinic_member.not_found', payload.clinicMemberId.toString());
        }

        if (!member.roles.includes(ClinicMemberRole.PROFESSIONAL)) {
            // Professional records require the linked member to have the PROFESSIONAL
            // role. Owners/admins/secretaries can edit clinical data via permissions, but
            // only professionals can be clinically responsible (responsibleProfessionalId).
            throw new ResourceNotFoundException(
                'clinic_member.role_mismatch',
                `Member ${member.id.toString()} has roles [${member.roles.join(', ')}], expected PROFESSIONAL.`
            );
        }

        const specialty = payload.specialty ?? null;
        const specialtyNormalized =
            payload.specialtyNormalized ?? (specialty === null ? null : inferSpecialtyGroup(specialty));
        const professionKind = payload.professionKind ?? inferProfessionKind(specialty, specialtyNormalized);

        const professional = Professional.create({
            clinicMemberId: payload.clinicMemberId,
            registrationNumber: payload.registrationNumber ?? null,
            specialty,
            specialtyNormalized,
            professionKind,
            council: payload.council === undefined ? getProfessionProfile(professionKind).council : payload.council,
            councilState: payload.councilState ?? null,
        });

        await this.professionalRepository.save(professional);

        this.eventDispatcher.dispatch(actor, professional);

        return new ProfessionalDto(professional);
    }
}
