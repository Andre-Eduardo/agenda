import {mock} from 'jest-mock-extended';
import {GetMemberProfessionProfileService} from '@application/professional-profile/services';
import type {Actor} from '@domain/@shared/actor';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import type {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberId, ClinicMemberRole} from '@domain/clinic-member/entities';
import {fakeClinicMember} from '@domain/clinic-member/entities/__tests__/fake-clinic-member';
import {ClinicId} from '@domain/clinic/entities';
import {ProfessionKind} from '@domain/professional-profile/entities';
import {Professional} from '@domain/professional/entities';
import type {ProfessionalRepository} from '@domain/professional/professional.repository';
import {EvolutionTemplateType} from '@domain/record/entities';
import {UserId} from '@domain/user/entities';

function setup() {
    const clinicMemberRepository = mock<ClinicMemberRepository>();
    const professionalRepository = mock<ProfessionalRepository>();
    const service = new GetMemberProfessionProfileService(clinicMemberRepository, professionalRepository);

    return {clinicMemberRepository, professionalRepository, service};
}

describe('GetMemberProfessionProfileService', () => {
    const clinicId = ClinicId.generate();
    const actor: Actor = {
        userId: UserId.generate(),
        clinicId,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    };

    it('returns the profile of the member profession', async () => {
        const {clinicMemberRepository, professionalRepository, service} = setup();
        const member = fakeClinicMember({clinicId, roles: [ClinicMemberRole.PROFESSIONAL]});

        clinicMemberRepository.findById.mockResolvedValue(member);
        professionalRepository.findByClinicMemberId.mockResolvedValue(
            Professional.create({
                clinicMemberId: member.id,
                registrationNumber: null,
                specialty: 'Psicologia',
                specialtyNormalized: null,
                defaultRoomId: null,
                professionKind: ProfessionKind.PSYCHOLOGY,
            })
        );

        const result = await service.execute({actor, payload: {memberId: member.id}});

        expect(result.kind).toBe(ProfessionKind.PSYCHOLOGY);
        expect(result.recordTemplate).toBe(EvolutionTemplateType.DAP);
    });

    it('falls back to medicine when the member has no professional record', async () => {
        const {clinicMemberRepository, professionalRepository, service} = setup();
        const member = fakeClinicMember({clinicId, roles: [ClinicMemberRole.PROFESSIONAL]});

        clinicMemberRepository.findById.mockResolvedValue(member);
        professionalRepository.findByClinicMemberId.mockResolvedValue(null);

        const result = await service.execute({actor, payload: {memberId: member.id}});

        expect(result.kind).toBe(ProfessionKind.MEDICINE);
    });

    it('hides members from other clinics', async () => {
        const {clinicMemberRepository, service} = setup();
        const member = fakeClinicMember({roles: [ClinicMemberRole.PROFESSIONAL]});

        clinicMemberRepository.findById.mockResolvedValue(member);

        await expect(service.execute({actor, payload: {memberId: member.id}})).rejects.toThrow(
            ResourceNotFoundException
        );
    });
});
