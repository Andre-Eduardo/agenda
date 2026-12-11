import {FormScoringService} from '@application/patient-form/services/form-scoring.service';
import {PHQ9_RISK_FLAG, STANDARD_FORM_TEMPLATES} from '@domain/form-template/catalog';
import type {FormAnswer, FormDefinitionJson} from '@domain/form-template/types';

function definition(code: string): FormDefinitionJson {
    const template = STANDARD_FORM_TEMPLATES.find((t) => t.code === code);

    if (!template) throw new Error(`Missing template ${code}`);

    return template.definition;
}

/** Respostas que somam `total`, distribuídas do primeiro ao último item (máx. 3 por item). */
function frequencyAnswers(prefix: string, items: number, total: number, overrides: FormAnswer[] = []): FormAnswer[] {
    let remaining = total;
    const answers = Array.from({length: items}, (_, index) => {
        const value = Math.min(3, remaining);

        remaining -= value;

        return {fieldId: `${prefix}_${index + 1}`, valueText: String(value)};
    });

    return answers.map((answer) => overrides.find((o) => o.fieldId === answer.fieldId) ?? answer);
}

describe('Standard scales scoring', () => {
    const scoring = new FormScoringService();

    it.each([
        [0, 'Mínima'],
        [4, 'Mínima'],
        [5, 'Leve'],
        [9, 'Leve'],
        [10, 'Moderada'],
        [14, 'Moderada'],
        [15, 'Moderadamente grave'],
        [19, 'Moderadamente grave'],
        [20, 'Grave'],
        [27, 'Grave'],
    ])('scores a PHQ-9 total of %i as %s', (total, classification) => {
        const result = scoring.compute(definition('escala_phq9'), frequencyAnswers('phq9', 9, total));

        expect(result).toMatchObject({totalScore: total, classification});
    });

    it('flags suicide risk when item 9 is above zero, whatever the total', () => {
        const answers = frequencyAnswers('phq9', 9, 0, [{fieldId: 'phq9_9', valueText: '1'}]);
        const result = scoring.compute(definition('escala_phq9'), answers);

        expect(result?.totalScore).toBe(1);
        expect(result?.flags).toEqual([PHQ9_RISK_FLAG]);
    });

    it('does not flag PHQ-9 when item 9 is zero', () => {
        const result = scoring.compute(definition('escala_phq9'), frequencyAnswers('phq9', 9, 24));

        expect(result?.flags).toBeUndefined();
    });

    it.each([
        [0, 'Mínima'],
        [4, 'Mínima'],
        [5, 'Leve'],
        [9, 'Leve'],
        [10, 'Moderada'],
        [14, 'Moderada'],
        [15, 'Grave'],
        [21, 'Grave'],
    ])('scores a GAD-7 total of %i as %s', (total, classification) => {
        const result = scoring.compute(definition('escala_gad7'), frequencyAnswers('gad7', 7, total));

        expect(result).toMatchObject({totalScore: total, classification});
    });

    it.each([
        [0, 'Sem dor'],
        [1, 'Dor leve'],
        [3, 'Dor leve'],
        [4, 'Dor moderada'],
        [6, 'Dor moderada'],
        [7, 'Dor intensa'],
        [10, 'Dor intensa'],
    ])('scores an EVA of %i as %s', (value, classification) => {
        const result = scoring.compute(definition('escala_eva'), [{fieldId: 'eva', valueNumber: value}]);

        expect(result).toMatchObject({totalScore: value, classification});
    });

    it.each([
        [60, 'Sem fraqueza significativa'],
        [48, 'Sem fraqueza significativa'],
        [47, 'Fraqueza significativa'],
        [36, 'Fraqueza significativa'],
        [35, 'Fraqueza grave'],
        [0, 'Fraqueza grave'],
    ])('scores an MRC sum of %i as %s', (total, classification) => {
        const fields = definition('escala_mrc').sections.flatMap((s) => s.fields);
        let remaining = total;
        const answers = fields.map((field) => {
            const value = Math.min(5, remaining);

            remaining -= value;

            return {fieldId: field.id, valueText: String(value)};
        });

        expect(fields).toHaveLength(12);
        expect(scoring.compute(definition('escala_mrc'), answers)).toMatchObject({totalScore: total, classification});
    });

    it('scores the physiotherapy re-evaluation by the EVA only', () => {
        const result = scoring.compute(definition('reavaliacao_fisioterapeutica'), [
            {fieldId: 'eva', valueNumber: 5},
            {fieldId: 'forca_muscular', valueText: '4'},
        ]);

        expect(result).toMatchObject({totalScore: 5, classification: 'Dor moderada'});
    });
});
