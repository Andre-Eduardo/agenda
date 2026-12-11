import {contentJsonSchema} from '@application/clinical-document/dtos/create-draft.dto';

const psyBase = {
    requester: 'Escola',
    purpose: 'Acompanhamento escolar',
    demand: 'Dificuldade de concentração',
    analysis: 'Análise',
    conclusion: 'Conclusão',
};

describe('contentJsonSchema (F21 council documents)', () => {
    it('requires the procedure in a psychological report', () => {
        expect(contentJsonSchema.safeParse({__type: 'PSY_REPORT', ...psyBase}).success).toBe(false);
        expect(contentJsonSchema.safeParse({__type: 'PSY_REPORT', ...psyBase, procedure: 'Sessões'}).success).toBe(
            true
        );
    });

    it('requires procedure and references in an expert report', () => {
        expect(
            contentJsonSchema.safeParse({__type: 'PSY_EXPERT_REPORT', ...psyBase, procedure: 'Testes'}).success
        ).toBe(false);
        expect(
            contentJsonSchema.safeParse({
                __type: 'PSY_EXPERT_REPORT',
                ...psyBase,
                procedure: 'Testes',
                references: 'CFP 06/2019',
            }).success
        ).toBe(true);
    });

    it('requires references in a psychological opinion', () => {
        expect(contentJsonSchema.safeParse({__type: 'PSY_OPINION', ...psyBase}).success).toBe(false);
        expect(contentJsonSchema.safeParse({__type: 'PSY_OPINION', ...psyBase, references: 'Ref'}).success).toBe(true);
    });

    it('requires requester and purpose in every psychological document', () => {
        expect(contentJsonSchema.safeParse({__type: 'PSY_DECLARATION', attendance: '14h'}).success).toBe(false);
        expect(
            contentJsonSchema.safeParse({
                __type: 'PSY_DECLARATION',
                requester: 'Empresa',
                purpose: 'Ausência',
                attendance: '14h',
            }).success
        ).toBe(true);
        expect(
            contentJsonSchema.safeParse({__type: 'PSY_CERTIFICATE', requester: 'Empresa', purpose: 'Afastamento'})
                .success
        ).toBe(false);
    });

    it('requires an ISO period in a physiotherapy report', () => {
        const report = {
            __type: 'PHYSIO_REPORT',
            purpose: 'Retorno ao trabalho',
            periodStart: '2026-10-01',
            periodEnd: '2026-11-30',
            diagnosis: 'Lombalgia',
            treatment: 'Cinesioterapia',
            evolution: 'Melhora',
            conclusion: 'Apto',
        };

        expect(contentJsonSchema.safeParse(report).success).toBe(true);
        expect(contentJsonSchema.safeParse({...report, periodStart: '01/10/2026'}).success).toBe(false);
    });
});
