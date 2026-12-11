import {ClinicalDocumentType} from '@domain/clinical-document/entities/clinical-document.entity';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {
    CouncilKind,
    getProfessionProfile,
    listProfessionProfiles,
    ProfessionKind,
    professionKindFromSpecialtyGroup,
    inferProfessionKind,
} from '@domain/professional-profile/entities';
import {ConductTag, EvolutionTemplateType} from '@domain/record/entities';

describe('professionKindFromSpecialtyGroup', () => {
    it.each([
        [AiSpecialtyGroup.MEDICINA_GERAL, ProfessionKind.MEDICINE],
        [AiSpecialtyGroup.MEDICINA_ESPECIALIZADA, ProfessionKind.MEDICINE],
        [AiSpecialtyGroup.REABILITACAO, ProfessionKind.PHYSIOTHERAPY],
        [AiSpecialtyGroup.SAUDE_MENTAL, ProfessionKind.PSYCHOLOGY],
        [AiSpecialtyGroup.NUTRICAO_DIETETICA, ProfessionKind.NUTRITION],
        [AiSpecialtyGroup.ENFERMAGEM, ProfessionKind.NURSING],
        [AiSpecialtyGroup.OUTROS, ProfessionKind.OTHER],
    ])('maps %s to %s', (group, kind) => {
        expect(professionKindFromSpecialtyGroup(group)).toBe(kind);
    });

    it('defaults to MEDICINE when the group is unknown', () => {
        expect(professionKindFromSpecialtyGroup(null)).toBe(ProfessionKind.MEDICINE);
    });
});

describe('inferProfessionKind', () => {
    it('keeps psychiatrists in medicine even though their AI group is mental health', () => {
        expect(inferProfessionKind('Psiquiatria', AiSpecialtyGroup.SAUDE_MENTAL)).toBe(ProfessionKind.MEDICINE);
    });

    it('falls back to the AI group mapping', () => {
        expect(inferProfessionKind('Psicologia clínica', AiSpecialtyGroup.SAUDE_MENTAL)).toBe(
            ProfessionKind.PSYCHOLOGY
        );
        expect(inferProfessionKind(null, null)).toBe(ProfessionKind.MEDICINE);
    });
});

describe('ProfessionProfile', () => {
    it('defines one profile per profession, in enum order', () => {
        expect(listProfessionProfiles().map((p) => p.kind)).toEqual(Object.values(ProfessionKind));
    });

    it('keeps medicine as the current behavior (SOAP, every conduct and document)', () => {
        const profile = getProfessionProfile(ProfessionKind.MEDICINE);

        expect(profile.council).toBe(CouncilKind.CRM);
        expect(profile.recordTemplate).toBe(EvolutionTemplateType.SOAP);
        expect(profile.recordSections.map((s) => s.title)).toEqual(['Subjetivo', 'Objetivo', 'Avaliação', 'Plano']);
        expect(profile.conductTags).toEqual([
            ConductTag.GUIDANCE,
            ConductTag.PRESCRIPTION,
            ConductTag.EXAM_REQUESTED,
            ConductTag.REFERRAL,
            ConductTag.FOLLOW_UP_SCHEDULED,
            ConductTag.THERAPY_ADJUSTMENT,
        ]);
        expect(profile.documentTypes).toEqual([
            ClinicalDocumentType.PRESCRIPTION,
            ClinicalDocumentType.PRESCRIPTION_SPECIAL,
            ClinicalDocumentType.MEDICAL_CERTIFICATE,
            ClinicalDocumentType.REFERRAL,
            ClinicalDocumentType.EXAM_REQUEST,
        ]);
        expect(profile.confidentialByDefault).toBe(false);
    });

    it('uses functional labels for physiotherapy', () => {
        const profile = getProfessionProfile(ProfessionKind.PHYSIOTHERAPY);

        expect(profile.council).toBe(CouncilKind.CREFITO);
        expect(profile.recordSections.map((s) => s.title)).toEqual([
            'Relato funcional',
            'Inspeção e testes',
            'Diagnóstico cinético-funcional',
            'Plano e exercícios',
        ]);
        expect(profile.suggestedForms).toContain('avaliacao_fisioterapeutica_inicial');
        expect(profile.scheduleDefaults.seriesDefaults).not.toBeNull();
    });

    it('opens DAP and keeps records confidential for psychology', () => {
        const profile = getProfessionProfile(ProfessionKind.PSYCHOLOGY);

        expect(profile.council).toBe(CouncilKind.CRP);
        expect(profile.recordTemplate).toBe(EvolutionTemplateType.DAP);
        expect(profile.recordSections.map((s) => s.letter)).toEqual(['d', 'a', 'p']);
        expect(profile.confidentialByDefault).toBe(true);
        expect(profile.documentTypes).not.toContain(ClinicalDocumentType.PRESCRIPTION);
        expect(profile.documentTypes).toEqual(
            expect.arrayContaining([
                ClinicalDocumentType.PSY_DECLARATION,
                ClinicalDocumentType.PSY_CERTIFICATE,
                ClinicalDocumentType.PSY_REPORT,
                ClinicalDocumentType.PSY_EXPERT_REPORT,
                ClinicalDocumentType.PSY_OPINION,
            ])
        );
    });

    it('offers the physiotherapy conducts only to physiotherapy', () => {
        expect(getProfessionProfile(ProfessionKind.PHYSIOTHERAPY).conductTags).toEqual(
            expect.arrayContaining([ConductTag.KINESIOTHERAPY, ConductTag.MANUAL_THERAPY, ConductTag.HOME_EXERCISES])
        );
        expect(getProfessionProfile(ProfessionKind.MEDICINE).conductTags).not.toContain(ConductTag.KINESIOTHERAPY);
    });

    it('offers only CREFITO documents and referrals to physiotherapy', () => {
        expect(getProfessionProfile(ProfessionKind.PHYSIOTHERAPY).documentTypes).toEqual([
            ClinicalDocumentType.PHYSIO_REPORT,
            ClinicalDocumentType.PHYSIO_CERTIFICATE,
            ClinicalDocumentType.REFERRAL,
        ]);
    });

    it.each(listProfessionProfiles().map((p) => [p.kind, p] as const))(
        '%s has a valid registration pattern and sections mapped to distinct fields',
        (_kind, profile) => {
            const format = profile.registrationFormat ?? {pattern: '.*', example: ''};

            expect(new RegExp(format.pattern).test(format.example)).toBe(true);

            const fields = profile.recordSections.map((s) => s.field);

            expect(new Set(fields).size).toBe(fields.length);
            expect(profile.conductTags.length).toBeGreaterThan(0);
            expect(profile.documentTypes.length).toBeGreaterThan(0);
        }
    );
});
