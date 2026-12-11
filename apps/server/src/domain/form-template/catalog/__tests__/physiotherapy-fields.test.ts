import {
    GONIOMETRY_PRESETS,
    STANDARD_FORM_TEMPLATES,
    structuredMeasurements,
    validateStructuredValue,
} from '@domain/form-template/catalog';

function fieldTypes(code: string): string[] {
    return (
        STANDARD_FORM_TEMPLATES.find((t) => t.code === code)?.definition.sections.flatMap((s) =>
            s.fields.map((f) => f.type)
        ) ?? []
    );
}

describe('physiotherapy structured fields', () => {
    it('accepts goniometry rows and indexes degrees by joint, movement and side', () => {
        const value = [
            {joint: 'ombro', movement: 'flexao', side: 'D', degrees: 120, reference: 180},
            {joint: 'coluna_lombar', movement: 'flexao', degrees: 60},
        ];

        expect(validateStructuredValue('goniometry', value)).toEqual([]);
        expect(structuredMeasurements('goniometry', value)).toEqual([
            {key: 'ombro_flexao_d', label: 'Ombro — Flexão D', value: 120},
            {key: 'coluna_lombar_flexao_na', label: 'Coluna toracolombar — Flexão', value: 60},
        ]);
    });

    it.each([
        ['goniometry', [{joint: 'ombro', movement: 'flexao', side: 'D', degrees: 400}]],
        ['goniometry', [{joint: 'ombro', side: 'D', degrees: 90}]],
        ['goniometry', {joint: 'ombro'}],
        ['muscle_strength', [{group: 'flexores_quadril', side: 'E', grade: 6}]],
        ['muscle_strength', [{group: 'flexores_quadril', side: 'X', grade: 3}]],
        ['special_tests', [{test: 'Lachman', side: 'D', result: 'MAYBE'}]],
        ['body_map', [{region: 'lua', intensity: 5}]],
        ['body_map', [{region: 'lombar', intensity: 11}]],
        ['body_map', [{region: 'lombar', intensity: 5, painType: 'cosquinha'}]],
    ] as const)('rejects an invalid %s value', (type, value) => {
        expect(validateStructuredValue(type, value).length).toBeGreaterThan(0);
    });

    it('indexes MRC grades and the highest pain intensity of the body map', () => {
        expect(structuredMeasurements('muscle_strength', [{group: 'extensores_joelho', side: 'E', grade: 4}])).toEqual([
            {key: 'extensores_joelho_e', label: 'Extensores do joelho E', value: 4},
        ]);
        expect(
            structuredMeasurements('body_map', [
                {region: 'lombar', intensity: 7, painType: 'queimacao'},
                {region: 'gluteo_d', intensity: 4},
            ])
        ).toEqual([{key: 'max_intensity', label: 'Maior intensidade de dor no mapa', value: 7}]);
        expect(structuredMeasurements('special_tests', [{test: 'Lasègue', side: 'D', result: 'POSITIVE'}])).toEqual([]);
    });

    it('keeps a positive reference for every goniometry preset', () => {
        for (const joint of GONIOMETRY_PRESETS) {
            for (const movement of joint.movements) expect(movement.reference).toBeGreaterThan(0);
        }
    });

    it('ships the revised initial assessment, the reassessment and the short session evolution', () => {
        for (const code of ['avaliacao_fisioterapeutica_inicial', 'reavaliacao_fisioterapeutica']) {
            expect(fieldTypes(code)).toEqual(
                expect.arrayContaining(['body_map', 'goniometry', 'muscle_strength', 'special_tests'])
            );
        }

        expect(fieldTypes('evolucao_sessao_fisioterapia')).toEqual([
            'number',
            'multiselect',
            'radio',
            'textarea',
            'textarea',
        ]);
    });
});
