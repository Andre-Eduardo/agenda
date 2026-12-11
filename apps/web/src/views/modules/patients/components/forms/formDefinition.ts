import {z} from 'zod';

/**
 * Leitura tipada do `definitionJson` de um FormTemplateVersion. O contrato vive no servidor
 * (`domain/form-template/types/form-definition.types.ts`); aqui validamos só o que a tela usa.
 */
const optionSchema = z.object({value: z.string(), label: z.string(), score: z.number().optional()});

const conditionSchema = z.object({
    fieldId: z.string(),
    operator: z.enum(['eq', 'neq', 'gt', 'lt', 'gte', 'lte', 'contains', 'in']),
    value: z.unknown(),
});

const fieldSchema = z.object({
    id: z.string(),
    type: z.enum([
        'text',
        'textarea',
        'number',
        'date',
        'datetime',
        'select',
        'multiselect',
        'radio',
        'checkbox',
        'boolean',
        'file',
        'score',
        'computed',
        'goniometry',
        'muscle_strength',
        'special_tests',
        'body_map',
    ]),
    label: z.string(),
    order: z.number(),
    placeholder: z.string().optional(),
    required: z.boolean().optional(),
    unit: z.string().optional(),
    options: z.array(optionSchema).optional(),
    showIf: conditionSchema.optional(),
    validation: z.object({min: z.number().optional(), max: z.number().optional()}).passthrough().optional(),
    ui: z
        .object({
            width: z.enum(['full', 'half', 'third']).optional(),
            hint: z.string().optional(),
        })
        .passthrough()
        .optional(),
});

const sectionSchema = z.object({
    id: z.string(),
    label: z.string(),
    order: z.number(),
    description: z.string().optional(),
    fields: z.array(fieldSchema),
});

const definitionSchema = z.object({
    id: z.string(),
    name: z.string(),
    category: z.string().optional(),
    sections: z.array(sectionSchema),
    scoring: z.object({enabled: z.boolean()}).passthrough().optional(),
});

export type FormFieldOption = z.infer<typeof optionSchema>;
export type FormFieldDefinition = z.infer<typeof fieldSchema>;
export type FormSectionDefinition = z.infer<typeof sectionSchema>;
export type FormDefinition = z.infer<typeof definitionSchema>;

export function parseFormDefinition(json: unknown): FormDefinition | null {
    const result = definitionSchema.safeParse(json);

    if (!result.success) return null;

    return {
        ...result.data,
        sections: [...result.data.sections]
            .sort((a, b) => a.order - b.order)
            .map((section) => ({...section, fields: [...section.fields].sort((a, b) => a.order - b.order)})),
    };
}

const answerSchema = z.object({
    fieldId: z.string(),
    valueText: z.string().nullish(),
    valueNumber: z.number().nullish(),
    valueBoolean: z.boolean().nullish(),
    valueDate: z.string().nullish(),
    valueJson: z.unknown().optional(),
});

export type FormAnswer = z.infer<typeof answerSchema>;
export type FormAnswers = Record<string, FormAnswer>;

export function parseAnswers(responseJson: unknown): FormAnswers {
    const result = z.object({answers: z.array(answerSchema)}).safeParse(responseJson);

    if (!result.success) return {};

    return Object.fromEntries(result.data.answers.map((answer) => [answer.fieldId, answer]));
}

const computedSchema = z.object({
    totalScore: z.number().optional(),
    classification: z.string().optional(),
    flags: z.array(z.string()).optional(),
});

export type FormComputed = z.infer<typeof computedSchema>;

export function parseComputed(computedJson: unknown): FormComputed | null {
    const result = computedSchema.safeParse(computedJson);

    return result.success ? result.data : null;
}

/** Respostas a enviar: só campos com valor, na forma que o servidor espera. */
export function answersToPayload(answers: FormAnswers): FormAnswer[] {
    return Object.values(answers).filter(
        (answer) =>
            (answer.valueText != null && answer.valueText !== '') ||
            answer.valueNumber != null ||
            answer.valueBoolean != null ||
            (answer.valueDate != null && answer.valueDate !== '') ||
            (Array.isArray(answer.valueJson) && answer.valueJson.length > 0)
    );
}

/** Tipos da fisioterapia estruturada (F20): a resposta é uma lista de linhas em `valueJson`. */
export const STRUCTURED_FIELD_TYPES = ['goniometry', 'muscle_strength', 'special_tests', 'body_map'] as const;
export type StructuredFieldType = (typeof STRUCTURED_FIELD_TYPES)[number];

export function isStructuredFieldType(type: FormFieldDefinition['type']): type is StructuredFieldType {
    return STRUCTURED_FIELD_TYPES.some((structured) => structured === type);
}

function answerValue(answer: FormAnswer | undefined): unknown {
    if (!answer) return undefined;

    return answer.valueText ?? answer.valueNumber ?? answer.valueBoolean ?? answer.valueDate ?? answer.valueJson;
}

/** Avalia `showIf` como o servidor: campo escondido não é exigido nem enviado. */
export function isFieldVisible(field: FormFieldDefinition, answers: FormAnswers): boolean {
    const condition = field.showIf;

    if (!condition) return true;

    const value = answerValue(answers[condition.fieldId]);
    const expected = condition.value;

    switch (condition.operator) {
        case 'eq':
            return value === expected;
        case 'neq':
            return value !== expected;
        case 'gt':
            return Number(value) > Number(expected);
        case 'lt':
            return Number(value) < Number(expected);
        case 'gte':
            return Number(value) >= Number(expected);
        case 'lte':
            return Number(value) <= Number(expected);
        case 'contains':
            return Array.isArray(value) ? value.includes(expected) : String(value ?? '').includes(String(expected));
        case 'in':
            return Array.isArray(expected) && expected.includes(value);
        default:
            return true;
    }
}

export const PHQ9_RISK_FLAG = 'RISCO_SUICIDA';

export function flagLabel(flag: string): string {
    return flag === PHQ9_RISK_FLAG ? 'Risco de suicídio: avaliar' : flag;
}
