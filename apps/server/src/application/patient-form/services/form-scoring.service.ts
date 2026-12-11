import {Injectable} from '@nestjs/common';
import type {
    FormAnswer,
    FormComputedJson,
    FormComputedScore,
    FormDefinitionJson,
    FormFieldDefinition,
} from '@domain/form-template/types';

@Injectable()
export class FormScoringService {
    /**
     * Computes scores and classifications from form answers based on the template definition.
     * Returns null if scoring is not enabled.
     */
    compute(definition: FormDefinitionJson, answers: FormAnswer[]): FormComputedJson | null {
        if (!definition.scoring?.enabled) return null;

        const answerMap = new Map(answers.map((a) => [a.fieldId, a]));
        const allFields = definition.sections.flatMap((s) => s.fields);
        const scores: FormComputedScore[] = [];
        const flags: string[] = [];
        let totalScore = 0;

        // Compute per-field scores
        for (const field of allFields) {
            if (!field.scoring) continue;
            const answer = answerMap.get(field.id);

            if (!answer) continue;

            const score = this.fieldScore(field, answer);

            if (score === null) continue;

            const weight = field.scoring.weight ?? 1;
            const weightedScore = score * weight;

            totalScore += weightedScore;

            scores.push({
                fieldId: field.id,
                label: field.label,
                value: weightedScore,
            });

            const fieldFlag = field.scoring.flagIfAtLeast;

            if (fieldFlag && score >= fieldFlag.min && !flags.includes(fieldFlag.flag)) {
                flags.push(fieldFlag.flag);
            }
        }

        // Apply scoring rules for classification
        let classification: string | undefined;

        const score = totalScore;

        for (const rule of definition.scoring.rules ?? []) {
            const matched = rule.ranges.find(
                (r: {min: number; max: number; classification: string; flag?: string}) =>
                    score >= r.min && score <= r.max
            );

            if (matched) {
                classification = matched.classification;

                if (matched.flag && !flags.includes(matched.flag)) flags.push(matched.flag);

                break;
            }
        }

        return {
            totalScore,
            classification,
            flags: flags.length > 0 ? flags : undefined,
            scores,
        };
    }

    /**
     * Pontuação bruta de um campo: a do item escolhido (com inversão, se configurada) ou, para
     * campos numéricos como a EVA, o próprio valor informado.
     */
    private fieldScore(field: FormFieldDefinition, answer: FormAnswer): number | null {
        if (field.type === 'number' || field.type === 'score') {
            return typeof answer.valueNumber === 'number' ? answer.valueNumber : null;
        }

        if (field.options === undefined || answer.valueText === undefined || answer.valueText === null) {
            return null;
        }

        const matchedOption = field.options.find((o) => o.value === answer.valueText);

        if (matchedOption?.score === undefined) return null;

        if (field.scoring?.reverseScore && field.options.length > 0) {
            const maxScore = Math.max(...field.options.map((o) => o.score ?? 0));

            return maxScore - matchedOption.score;
        }

        return matchedOption.score;
    }
}
