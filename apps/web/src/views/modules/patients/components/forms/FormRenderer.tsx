import type {ReactNode} from 'react';
import {Field, FormGrid} from '@/components/ui/componentes/field';
import {Input} from '@/components/ui/componentes/input';
import {NativeSelect} from '@/components/ui/componentes/native-select';
import {Textarea} from '@/components/ui/componentes/textarea';
import {css, cx} from '@/styled-system/css';
import {
    isFieldVisible,
    isStructuredFieldType,
    type FormAnswer,
    type FormAnswers,
    type FormDefinition,
    type FormFieldDefinition,
} from './formDefinition';
import {StructuredField} from './PhysioFields';

const sectionRoot = css({display: 'flex', flexDirection: 'column', gap: '4', py: '4'});
const sectionTitle = css({fontSize: 'sm', fontWeight: 'medium', color: 'text.primary'});
const sectionDescription = css({fontSize: 'xs', color: 'text.secondary'});
const choiceList = css({display: 'flex', flexWrap: 'wrap', gap: '2'});
const choice = css({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '2',
    px: '3',
    py: '1.5',
    borderWidth: '1px',
    borderColor: 'border',
    rounded: 'md',
    fontSize: 'sm',
    cursor: 'pointer',
    color: 'text.secondary',
    _hover: {borderColor: 'border.hover'},
});
const choiceOn = css({borderColor: 'primary', bg: 'primary.surface', color: 'primary.text'});
const choiceDisabled = css({cursor: 'default', opacity: '0.8'});
const readValue = css({fontSize: 'sm', color: 'text.primary', whiteSpace: 'pre-wrap'});
const readEmpty = css({fontSize: 'sm', color: 'text.tertiary'});
const monoValue = css({fontFamily: 'mono', fontVariantNumeric: 'tabular-nums'});

const WIDTH_COLS = {full: 12, half: 6, third: 4} as const;

function selectedValues(answer: FormAnswer | undefined): string[] {
    return Array.isArray(answer?.valueJson) ? answer.valueJson.filter((v): v is string => typeof v === 'string') : [];
}

function yesNo(value: boolean | null | undefined): string | null {
    if (value == null) return null;

    return value ? 'Sim' : 'Não';
}

function displayValue(field: FormFieldDefinition, answer: FormAnswer | undefined): string | null {
    if (!answer) return null;

    const optionLabel = (value: string) => field.options?.find((o) => o.value === value)?.label ?? value;

    switch (field.type) {
        case 'number':
        case 'score':
            return answer.valueNumber == null ? null : `${answer.valueNumber}${field.unit ? ` ${field.unit}` : ''}`;
        case 'select':
        case 'radio':
            return answer.valueText ? optionLabel(answer.valueText) : null;
        case 'multiselect':
        case 'checkbox':
            if (!field.options) return yesNo(answer.valueBoolean);

            return selectedValues(answer).map(optionLabel).join(', ') || null;
        case 'boolean':
            return yesNo(answer.valueBoolean);
        case 'date':
        case 'datetime':
            return answer.valueDate ?? null;
        case 'text':
        case 'textarea':
        case 'file':
        case 'computed':
        case 'goniometry':
        case 'muscle_strength':
        case 'special_tests':
        case 'body_map':
        default:
            return answer.valueText ?? null;
    }
}

interface FieldInputProps {
    field: FormFieldDefinition;
    answer: FormAnswer | undefined;
    onChange: (answer: FormAnswer) => void;
}

function FieldInput({field, answer, onChange}: FieldInputProps): ReactNode {
    const id = `field-${field.id}`;

    if (isStructuredFieldType(field.type)) {
        return <StructuredField type={field.type} field={field} answer={answer} onChange={onChange} />;
    }

    switch (field.type) {
        case 'textarea':
            return (
                <Textarea
                    id={id}
                    value={answer?.valueText ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) => onChange({fieldId: field.id, valueText: e.target.value})}
                />
            );
        case 'number':
        case 'score':
            return (
                <Input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    className={monoValue}
                    min={field.validation?.min}
                    max={field.validation?.max}
                    value={answer?.valueNumber ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) =>
                        onChange({
                            fieldId: field.id,
                            valueNumber: e.target.value === '' ? null : Number(e.target.value),
                        })
                    }
                />
            );
        case 'date':
        case 'datetime':
            return (
                <Input
                    id={id}
                    type={field.type === 'date' ? 'date' : 'datetime-local'}
                    value={answer?.valueDate ?? ''}
                    onChange={(e) => onChange({fieldId: field.id, valueDate: e.target.value})}
                />
            );
        case 'select':
            return (
                <NativeSelect
                    id={id}
                    value={answer?.valueText ?? ''}
                    onChange={(e) => onChange({fieldId: field.id, valueText: e.target.value || null})}
                >
                    <option value="">Selecione…</option>
                    {field.options?.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </NativeSelect>
            );
        case 'radio':
            return (
                <div className={choiceList} role="radiogroup" aria-label={field.label}>
                    {field.options?.map((option) => {
                        const on = answer?.valueText === option.value;

                        return (
                            <label key={option.value} className={cx(choice, on && choiceOn)}>
                                <input
                                    type="radio"
                                    aria-label={option.label}
                                    name={id}
                                    value={option.value}
                                    checked={on}
                                    onChange={() => onChange({fieldId: field.id, valueText: option.value})}
                                />
                                {option.label}
                            </label>
                        );
                    })}
                </div>
            );
        case 'multiselect':
        case 'checkbox': {
            if (!field.options) {
                return (
                    <label className={cx(choice, answer?.valueBoolean && choiceOn)}>
                        <input
                            type="checkbox"
                            aria-label={field.label}
                            checked={answer?.valueBoolean ?? false}
                            onChange={(e) => onChange({fieldId: field.id, valueBoolean: e.target.checked})}
                        />
                        Sim
                    </label>
                );
            }

            const selected = selectedValues(answer);

            return (
                <div className={choiceList}>
                    {field.options.map((option) => {
                        const on = selected.includes(option.value);

                        return (
                            <label key={option.value} className={cx(choice, on && choiceOn)}>
                                <input
                                    type="checkbox"
                                    aria-label={option.label}
                                    checked={on}
                                    onChange={() =>
                                        onChange({
                                            fieldId: field.id,
                                            valueJson: on
                                                ? selected.filter((v) => v !== option.value)
                                                : [...selected, option.value],
                                        })
                                    }
                                />
                                {option.label}
                            </label>
                        );
                    })}
                </div>
            );
        }
        case 'boolean':
            return (
                <div className={choiceList} role="radiogroup" aria-label={field.label}>
                    {[
                        {value: true, label: 'Sim'},
                        {value: false, label: 'Não'},
                    ].map((option) => {
                        const on = answer?.valueBoolean === option.value;

                        return (
                            <label key={option.label} className={cx(choice, on && choiceOn)}>
                                <input
                                    type="radio"
                                    aria-label={option.label}
                                    name={id}
                                    checked={on}
                                    onChange={() => onChange({fieldId: field.id, valueBoolean: option.value})}
                                />
                                {option.label}
                            </label>
                        );
                    })}
                </div>
            );
        case 'file':
        case 'computed':
            return <span className={readEmpty}>Preenchido automaticamente</span>;
        case 'text':
        default:
            return (
                <Input
                    id={id}
                    value={answer?.valueText ?? ''}
                    placeholder={field.placeholder}
                    onChange={(e) => onChange({fieldId: field.id, valueText: e.target.value})}
                />
            );
    }
}

export interface FormRendererProps {
    definition: FormDefinition;
    answers: FormAnswers;
    onChange?: (answer: FormAnswer) => void;
    readOnly?: boolean;
}

/** Renderiza um formulário a partir do `definitionJson` (edição ou leitura). */
export function FormRenderer({definition, answers, onChange, readOnly = false}: FormRendererProps) {
    return (
        <div>
            {definition.sections.map((section) => (
                <section key={section.id} className={sectionRoot} aria-label={section.label}>
                    <div>
                        <div className={sectionTitle}>{section.label}</div>
                        {section.description && <div className={sectionDescription}>{section.description}</div>}
                    </div>
                    <FormGrid>
                        {section.fields
                            .filter((field) => isFieldVisible(field, answers))
                            .map((field) => {
                                const answer = answers[field.id];
                                const cols = WIDTH_COLS[field.ui?.width ?? 'full'];

                                if (readOnly && isStructuredFieldType(field.type)) {
                                    return (
                                        <Field key={field.id} label={field.label} cols={cols}>
                                            <StructuredField type={field.type} field={field} answer={answer} readOnly />
                                        </Field>
                                    );
                                }

                                if (readOnly) {
                                    const value = displayValue(field, answer);

                                    return (
                                        <Field key={field.id} label={field.label} cols={cols}>
                                            {value ? (
                                                <p className={cx(readValue, field.type === 'number' && monoValue)}>
                                                    {value}
                                                </p>
                                            ) : (
                                                <p className={cx(readEmpty, choiceDisabled)}>Não respondido</p>
                                            )}
                                        </Field>
                                    );
                                }

                                return (
                                    <Field
                                        key={field.id}
                                        label={field.label}
                                        required={field.required}
                                        hint={field.ui?.hint}
                                        htmlFor={`field-${field.id}`}
                                        cols={cols}
                                    >
                                        <FieldInput field={field} answer={answer} onChange={(a) => onChange?.(a)} />
                                    </Field>
                                );
                            })}
                    </FormGrid>
                </section>
            ))}
        </div>
    );
}
