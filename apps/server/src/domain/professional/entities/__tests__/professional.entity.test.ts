import {ClinicMemberId} from '@domain/clinic-member/entities';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {CouncilKind, ProfessionKind} from '@domain/professional-profile/entities';
import {Professional} from '@domain/professional/entities';

describe('Professional', () => {
    it('infers the profession from the specialty when none is given', () => {
        const professional = Professional.create({
            clinicMemberId: ClinicMemberId.generate(),
            registrationNumber: null,
            specialty: 'Fisioterapia',
            specialtyNormalized: AiSpecialtyGroup.REABILITACAO,
            defaultRoomId: null,
        });

        expect(professional.professionKind).toBe(ProfessionKind.PHYSIOTHERAPY);
        expect(professional.council).toBeNull();
    });

    it('defaults to medicine, the current behavior, without specialty', () => {
        const professional = Professional.create({
            clinicMemberId: ClinicMemberId.generate(),
            registrationNumber: null,
            specialty: null,
            specialtyNormalized: null,
            defaultRoomId: null,
        });

        expect(professional.professionKind).toBe(ProfessionKind.MEDICINE);
    });

    it('changes profession and council', () => {
        const professional = Professional.create({
            clinicMemberId: ClinicMemberId.generate(),
            registrationNumber: null,
            specialty: null,
            specialtyNormalized: null,
            defaultRoomId: null,
        });

        professional.change({professionKind: ProfessionKind.PSYCHOLOGY, council: CouncilKind.CRP, councilState: 'SP'});

        expect(professional.toJSON()).toMatchObject({
            professionKind: ProfessionKind.PSYCHOLOGY,
            council: CouncilKind.CRP,
            councilState: 'SP',
        });
    });
});
