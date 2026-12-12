import {ClinicalDocumentType} from '@domain/clinical-document/entities/clinical-document.entity';
import {CouncilKind, ProfessionKind} from '@domain/professional-profile/entities/profession-kind';
import {
    ConductTag,
    EvolutionTemplateType,
    RecordConfidentiality,
    RecordKind,
} from '@domain/record/entities/record.entity';

/** Campo do registro clínico (Record) que recebe o texto de uma seção do template. */
export type RecordSectionField = 'subjective' | 'objective' | 'assessment' | 'plan';

export type RecordSectionDefinition = {
    field: RecordSectionField;
    /** Letra curta exibida ao lado do campo (S, O, A, P, D...). */
    letter: string;
    title: string;
    hint: string;
    placeholder: string;
};

export type RecordKindOption = {
    kind: RecordKind;
    label: string;
};

export type RegistrationFormat = {
    /** Expressão regular (source) do número de registro sem a sigla do conselho e a UF. */
    pattern: string;
    example: string;
};

export type SeriesDefaults = {
    sessions: number;
    intervalDays: number;
};

export type ScheduleDefaults = {
    durationMinutes: number;
    /** Padrão para criar série de sessões (F18). `null` quando a profissão não trabalha em série. */
    seriesDefaults: SeriesDefaults | null;
};

/**
 * Perfil de uma profissão: tudo o que muda entre médico, fisioterapeuta, psicólogo etc.
 * Definido em código e versionado (não editável pela clínica no MVP). As telas leem rótulos e
 * opções daqui, sem `if (profissão === ...)` espalhado.
 */
export type ProfessionProfile = {
    kind: ProfessionKind;
    /** Versão da definição; incremente quando mudar o perfil. */
    version: number;
    label: string;
    council: CouncilKind | null;
    registrationFormat: RegistrationFormat | null;
    recordTemplate: EvolutionTemplateType;
    recordTitle: string;
    recordSections: RecordSectionDefinition[];
    /** Tipos de registro permitidos (F22: tipos do CFP). Vazio = segue o `AttendanceType`. */
    recordKinds: RecordKindOption[];
    conductTags: ConductTag[];
    /** Códigos de FormTemplate sugeridos para a profissão (F16/F20). */
    suggestedForms: string[];
    documentTypes: ClinicalDocumentType[];
    /** Registros da profissão nascem sigilosos (F22). */
    confidentialByDefault: boolean;
    /** Como o registro sigiloso aparece para quem não pode lê-lo (ex.: "Sessão de psicologia"). */
    confidentialRecordLabel: string | null;
    scheduleDefaults: ScheduleDefaults;
};

/** Registro documental do psicólogo (Resolução CFP nº 01/2009, art. 2º). */
const PSYCHOLOGY_RECORD_KINDS: RecordKindOption[] = [
    {kind: RecordKind.ANAMNESIS, label: 'Anamnese'},
    {kind: RecordKind.SESSION_EVOLUTION, label: 'Evolução da sessão'},
    {kind: RecordKind.REFERRAL_OR_CLOSURE, label: 'Encaminhamento ou encerramento'},
    {kind: RecordKind.ISSUED_DOCUMENT, label: 'Documento emitido'},
    {kind: RecordKind.OTHER, label: 'Outro registro'},
];

const SOAP_SECTIONS: RecordSectionDefinition[] = [
    {
        field: 'subjective',
        letter: 's',
        title: 'Subjetivo',
        hint: 'O que o paciente diz.',
        placeholder: 'Queixa principal, história da doença atual, sintomas relatados pelo paciente…',
    },
    {
        field: 'objective',
        letter: 'o',
        title: 'Objetivo',
        hint: 'O que você observa e examina.',
        placeholder: 'Exame físico, achados clínicos, resultados de exames…',
    },
    {
        field: 'assessment',
        letter: 'a',
        title: 'Avaliação',
        hint: 'Sua interpretação clínica.',
        placeholder: 'Hipóteses diagnósticas, diagnóstico principal, diagnósticos diferenciais…',
    },
    {
        field: 'plan',
        letter: 'p',
        title: 'Plano',
        hint: 'Conduta definida.',
        placeholder: 'Tratamento, medicações, encaminhamentos, orientações, retorno…',
    },
];

const PHYSIOTHERAPY_SECTIONS: RecordSectionDefinition[] = [
    {
        field: 'subjective',
        letter: 's',
        title: 'Relato funcional',
        hint: 'Queixa, dor e limitações nas atividades.',
        placeholder: 'Queixa principal, escala de dor, atividades que o paciente não consegue fazer…',
    },
    {
        field: 'objective',
        letter: 'o',
        title: 'Inspeção e testes',
        hint: 'O que você observa, mede e testa.',
        placeholder: 'Inspeção, palpação, ADM, força muscular, testes especiais…',
    },
    {
        field: 'assessment',
        letter: 'a',
        title: 'Diagnóstico cinético-funcional',
        hint: 'Sua interpretação funcional.',
        placeholder: 'Disfunções de movimento, estruturas acometidas, prognóstico…',
    },
    {
        field: 'plan',
        letter: 'p',
        title: 'Plano e exercícios',
        hint: 'Condutas e exercícios da sessão.',
        placeholder: 'Recursos utilizados, exercícios, orientações domiciliares, próxima sessão…',
    },
];

const DAP_SECTIONS: RecordSectionDefinition[] = [
    {
        field: 'subjective',
        letter: 'd',
        title: 'Dados',
        hint: 'O que aconteceu na sessão.',
        placeholder: 'Relato do paciente, temas trazidos, comportamento observado…',
    },
    {
        field: 'assessment',
        letter: 'a',
        title: 'Avaliação',
        hint: 'Sua leitura clínica da sessão.',
        placeholder: 'Hipóteses, evolução em relação aos objetivos terapêuticos…',
    },
    {
        field: 'plan',
        letter: 'p',
        title: 'Plano',
        hint: 'Próximos passos.',
        placeholder: 'Intervenções planejadas, tarefas, frequência das sessões…',
    },
];

/** Condutas gerais (as da fisioterapia ficam só no perfil dela). */
const ALL_CONDUCT_TAGS = [
    ConductTag.GUIDANCE,
    ConductTag.PRESCRIPTION,
    ConductTag.EXAM_REQUESTED,
    ConductTag.REFERRAL,
    ConductTag.FOLLOW_UP_SCHEDULED,
    ConductTag.THERAPY_ADJUSTMENT,
];
const MEDICAL_DOCUMENT_TYPES: ClinicalDocumentType[] = [
    ClinicalDocumentType.PRESCRIPTION,
    ClinicalDocumentType.PRESCRIPTION_SPECIAL,
    ClinicalDocumentType.MEDICAL_CERTIFICATE,
    ClinicalDocumentType.REFERRAL,
    ClinicalDocumentType.EXAM_REQUEST,
];

/** Resolução CFP nº 06/2019: declaração, atestado, relatório, laudo e parecer. */
const PSYCHOLOGY_DOCUMENT_TYPES: ClinicalDocumentType[] = [
    ClinicalDocumentType.PSY_DECLARATION,
    ClinicalDocumentType.PSY_CERTIFICATE,
    ClinicalDocumentType.PSY_REPORT,
    ClinicalDocumentType.PSY_EXPERT_REPORT,
    ClinicalDocumentType.PSY_OPINION,
    ClinicalDocumentType.REFERRAL,
];

const PHYSIOTHERAPY_DOCUMENT_TYPES: ClinicalDocumentType[] = [
    ClinicalDocumentType.PHYSIO_REPORT,
    ClinicalDocumentType.PHYSIO_CERTIFICATE,
    ClinicalDocumentType.REFERRAL,
];

export const PROFESSION_PROFILES: Readonly<Record<ProfessionKind, ProfessionProfile>> = {
    [ProfessionKind.MEDICINE]: {
        kind: ProfessionKind.MEDICINE,
        version: 1,
        label: 'Medicina',
        council: CouncilKind.CRM,
        registrationFormat: {pattern: '^\\d{4,7}$', example: '123456'},
        recordTemplate: EvolutionTemplateType.SOAP,
        recordTitle: 'Evolução clínica (SOAP)',
        recordSections: SOAP_SECTIONS,
        recordKinds: [],
        conductTags: ALL_CONDUCT_TAGS,
        suggestedForms: ['anamnese_medica_basica'],
        documentTypes: MEDICAL_DOCUMENT_TYPES,
        confidentialByDefault: false,
        confidentialRecordLabel: null,
        scheduleDefaults: {durationMinutes: 30, seriesDefaults: null},
    },
    [ProfessionKind.PHYSIOTHERAPY]: {
        kind: ProfessionKind.PHYSIOTHERAPY,
        version: 3,
        label: 'Fisioterapia',
        council: CouncilKind.CREFITO,
        registrationFormat: {pattern: '^\\d{4,7}-?[A-Z]{1,2}$', example: '123456-F'},
        recordTemplate: EvolutionTemplateType.SOAP,
        recordTitle: 'Evolução fisioterapêutica',
        recordSections: PHYSIOTHERAPY_SECTIONS,
        recordKinds: [],
        conductTags: [
            ConductTag.KINESIOTHERAPY,
            ConductTag.MANUAL_THERAPY,
            ConductTag.MYOFASCIAL_RELEASE,
            ConductTag.ELECTROTHERAPY,
            ConductTag.THERAPEUTIC_ULTRASOUND,
            ConductTag.LASER_THERAPY,
            ConductTag.CRYOTHERAPY,
            ConductTag.THERMOTHERAPY,
            ConductTag.TAPING,
            ConductTag.CLINICAL_PILATES,
            ConductTag.PROPRIOCEPTIVE_TRAINING,
            ConductTag.NEURAL_MOBILIZATION,
            ConductTag.HOME_EXERCISES,
            ConductTag.GUIDANCE,
            ConductTag.THERAPY_ADJUSTMENT,
            ConductTag.REFERRAL,
            ConductTag.FOLLOW_UP_SCHEDULED,
        ],
        suggestedForms: [
            'avaliacao_fisioterapeutica_inicial',
            'evolucao_sessao_fisioterapia',
            'reavaliacao_fisioterapeutica',
            'escala_eva',
            'escala_mrc',
        ],
        documentTypes: PHYSIOTHERAPY_DOCUMENT_TYPES,
        confidentialByDefault: false,
        confidentialRecordLabel: null,
        scheduleDefaults: {durationMinutes: 50, seriesDefaults: {sessions: 10, intervalDays: 7}},
    },
    [ProfessionKind.PSYCHOLOGY]: {
        kind: ProfessionKind.PSYCHOLOGY,
        version: 3,
        label: 'Psicologia',
        council: CouncilKind.CRP,
        registrationFormat: {pattern: '^\\d{2}\\/?\\d{4,6}$', example: '06/123456'},
        recordTemplate: EvolutionTemplateType.DAP,
        recordTitle: 'Registro de sessão (DAP)',
        recordSections: DAP_SECTIONS,
        recordKinds: PSYCHOLOGY_RECORD_KINDS,
        conductTags: [ConductTag.GUIDANCE, ConductTag.REFERRAL, ConductTag.FOLLOW_UP_SCHEDULED],
        suggestedForms: ['avaliacao_psicologica_inicial', 'escala_phq9', 'escala_gad7'],
        documentTypes: PSYCHOLOGY_DOCUMENT_TYPES,
        confidentialByDefault: true,
        confidentialRecordLabel: 'Sessão de psicologia',
        scheduleDefaults: {durationMinutes: 50, seriesDefaults: {sessions: 4, intervalDays: 7}},
    },
    [ProfessionKind.NUTRITION]: {
        kind: ProfessionKind.NUTRITION,
        version: 1,
        label: 'Nutrição',
        council: CouncilKind.CRN,
        registrationFormat: {pattern: '^\\d{3,6}$', example: '12345'},
        recordTemplate: EvolutionTemplateType.SOAP,
        recordTitle: 'Evolução nutricional (SOAP)',
        recordSections: SOAP_SECTIONS,
        recordKinds: [],
        conductTags: [
            ConductTag.GUIDANCE,
            ConductTag.EXAM_REQUESTED,
            ConductTag.REFERRAL,
            ConductTag.FOLLOW_UP_SCHEDULED,
        ],
        suggestedForms: [],
        documentTypes: [ClinicalDocumentType.REFERRAL, ClinicalDocumentType.EXAM_REQUEST],
        confidentialByDefault: false,
        confidentialRecordLabel: null,
        scheduleDefaults: {durationMinutes: 45, seriesDefaults: null},
    },
    [ProfessionKind.NURSING]: {
        kind: ProfessionKind.NURSING,
        version: 1,
        label: 'Enfermagem',
        council: CouncilKind.COREN,
        registrationFormat: {pattern: '^\\d{3,7}$', example: '123456'},
        recordTemplate: EvolutionTemplateType.SOAP,
        recordTitle: 'Evolução de enfermagem (SOAP)',
        recordSections: SOAP_SECTIONS,
        recordKinds: [],
        conductTags: [ConductTag.GUIDANCE, ConductTag.REFERRAL, ConductTag.FOLLOW_UP_SCHEDULED],
        suggestedForms: [],
        documentTypes: [ClinicalDocumentType.REFERRAL],
        confidentialByDefault: false,
        confidentialRecordLabel: null,
        scheduleDefaults: {durationMinutes: 30, seriesDefaults: null},
    },
    [ProfessionKind.OTHER]: {
        kind: ProfessionKind.OTHER,
        version: 1,
        label: 'Outra profissão',
        council: null,
        registrationFormat: null,
        recordTemplate: EvolutionTemplateType.SOAP,
        recordTitle: 'Evolução (SOAP)',
        recordSections: SOAP_SECTIONS,
        recordKinds: [],
        conductTags: [ConductTag.GUIDANCE, ConductTag.REFERRAL, ConductTag.FOLLOW_UP_SCHEDULED],
        suggestedForms: [],
        documentTypes: [ClinicalDocumentType.REFERRAL],
        confidentialByDefault: false,
        confidentialRecordLabel: null,
        scheduleDefaults: {durationMinutes: 30, seriesDefaults: null},
    },
};

export function getProfessionProfile(kind: ProfessionKind): ProfessionProfile {
    return PROFESSION_PROFILES[kind];
}

export function listProfessionProfiles(): ProfessionProfile[] {
    return Object.values(ProfessionKind).map((kind) => PROFESSION_PROFILES[kind]);
}

/** Sigilo com que nasce o registro de um profissional desta profissão (F22). */
export function recordConfidentialityFor(kind: ProfessionKind): RecordConfidentiality {
    return PROFESSION_PROFILES[kind].confidentialByDefault
        ? RecordConfidentiality.AUTHOR_ONLY
        : RecordConfidentiality.STANDARD;
}

const DEFAULT_CONFIDENTIAL_LABEL = 'Registro sigiloso';

/**
 * Como um registro `AUTHOR_ONLY` aparece para quem não pode lê-lo: mostra que houve atendimento,
 * sem o conteúdo. Ex.: "Sessão de psicologia em 05/12 (conteúdo sigiloso)".
 */
export function confidentialRecordPlaceholder(kind: ProfessionKind | null, date: Date): string {
    const label =
        (kind === null ? null : PROFESSION_PROFILES[kind].confidentialRecordLabel) ?? DEFAULT_CONFIDENTIAL_LABEL;
    const day = date.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo'});

    return `${label} em ${day} (conteúdo sigiloso)`;
}

/**
 * Como um registro `STANDARD` de outro autor aparece para quem tem acesso ao prontuário: mostra
 * que a evolução existe, de quem e quando, sem o conteúdo (só o autor lê o texto).
 * Ex.: "Evolução em 05/12 (conteúdo restrito ao autor)".
 */
export function authorRestrictedRecordPlaceholder(date: Date): string {
    const day = date.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo'});

    return `Evolução em ${day} (conteúdo restrito ao autor)`;
}
