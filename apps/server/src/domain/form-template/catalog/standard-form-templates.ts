import {AiSpecialtyGroup} from '@domain/form-template/entities/ai-specialty-group';
import type {FormDefinitionJson, FormFieldDefinition, FormFieldOption} from '@domain/form-template/types';

/**
 * Formulários padronizados que vêm instalados em toda clínica (templates globais, `clinicId = null`).
 * Instalados na subida do servidor quando ainda não existem (ver StandardFormTemplatesInstaller).
 *
 * Textos do PHQ-9 e do GAD-7 seguem a versão brasileira distribuída pela Pfizer, de uso livre,
 * sem necessidade de permissão. Para mudar uma definição já publicada, crie uma nova versão.
 */
export type StandardFormTemplate = {
    code: string;
    name: string;
    description: string;
    specialtyGroup: AiSpecialtyGroup;
    specialtyLabel: string;
    /**
     * Revisão do modelo no catálogo. Quando a versão publicada tem revisão menor
     * (`definition.metadata.revision`, ausente = 1), o instalador publica uma nova versão.
     */
    revision: number;
    definition: FormDefinitionJson;
};

const FREQUENCY_OPTIONS: FormFieldOption[] = [
    {value: '0', label: 'Nenhuma vez', score: 0},
    {value: '1', label: 'Vários dias', score: 1},
    {value: '2', label: 'Mais da metade dos dias', score: 2},
    {value: '3', label: 'Quase todos os dias', score: 3},
];

function frequencyItem(id: string, order: number, label: string): FormFieldDefinition {
    return {id, type: 'radio', label, order, required: true, options: FREQUENCY_OPTIONS, scoring: {weight: 1}};
}

const MRC_OPTIONS: FormFieldOption[] = [
    {value: '0', label: '0 — Sem contração', score: 0},
    {value: '1', label: '1 — Contração visível sem movimento', score: 1},
    {value: '2', label: '2 — Movimento sem gravidade', score: 2},
    {value: '3', label: '3 — Movimento contra a gravidade', score: 3},
    {value: '4', label: '4 — Movimento contra resistência parcial', score: 4},
    {value: '5', label: '5 — Força normal', score: 5},
];

const MRC_GROUPS: Array<{id: string; label: string}> = [
    {id: 'abducao_ombro', label: 'Abdução do ombro'},
    {id: 'flexao_cotovelo', label: 'Flexão do cotovelo'},
    {id: 'extensao_punho', label: 'Extensão do punho'},
    {id: 'flexao_quadril', label: 'Flexão do quadril'},
    {id: 'extensao_joelho', label: 'Extensão do joelho'},
    {id: 'dorsiflexao_tornozelo', label: 'Dorsiflexão do tornozelo'},
];

const EVA_FIELD: FormFieldDefinition = {
    id: 'eva',
    type: 'number',
    label: 'Intensidade da dor agora (0 = sem dor, 10 = pior dor imaginável)',
    order: 1,
    required: true,
    validation: {min: 0, max: 10},
    scoring: {weight: 1},
    ui: {hint: 'Escala visual analógica (EVA)'},
};

const MAPA_DOR_FIELD = (order: number): FormFieldDefinition => ({
    id: 'mapa_dor',
    type: 'body_map',
    label: 'Mapa da dor',
    order,
    ui: {hint: 'Toque nas regiões com dor e marque a intensidade (0 a 10) e o tipo.'},
});

const ADM_FIELD = (order: number): FormFieldDefinition => ({
    id: 'adm',
    type: 'goniometry',
    label: 'Amplitude de movimento (goniometria)',
    order,
    unit: 'graus',
});

const FORCA_FIELD = (order: number): FormFieldDefinition => ({
    id: 'forca',
    type: 'muscle_strength',
    label: 'Força muscular por grupo (MRC 0 a 5)',
    order,
});

const TESTES_ESPECIAIS_FIELD = (order: number): FormFieldDefinition => ({
    id: 'testes_especiais',
    type: 'special_tests',
    label: 'Testes especiais',
    order,
});

const SESSION_FREQUENCY_OPTIONS: FormFieldOption[] = [
    {value: '1x_semana', label: '1x por semana'},
    {value: '2x_semana', label: '2x por semana'},
    {value: '3x_semana', label: '3x por semana'},
    {value: '5x_semana', label: '5x por semana'},
];

const PHYSIO_CONDUCT_OPTIONS: FormFieldOption[] = [
    {value: 'KINESIOTHERAPY', label: 'Cinesioterapia'},
    {value: 'MANUAL_THERAPY', label: 'Terapia manual'},
    {value: 'MYOFASCIAL_RELEASE', label: 'Liberação miofascial'},
    {value: 'ELECTROTHERAPY', label: 'Eletroterapia/TENS'},
    {value: 'THERAPEUTIC_ULTRASOUND', label: 'Ultrassom terapêutico'},
    {value: 'LASER_THERAPY', label: 'Laserterapia'},
    {value: 'CRYOTHERAPY', label: 'Crioterapia'},
    {value: 'THERMOTHERAPY', label: 'Termoterapia'},
    {value: 'TAPING', label: 'Bandagem'},
    {value: 'CLINICAL_PILATES', label: 'Pilates clínico'},
    {value: 'PROPRIOCEPTIVE_TRAINING', label: 'Treino proprioceptivo'},
    {value: 'NEURAL_MOBILIZATION', label: 'Mobilização neural'},
];

const EVA_RANGES = [
    {min: 0, max: 0, classification: 'Sem dor'},
    {min: 1, max: 3, classification: 'Dor leve'},
    {min: 4, max: 6, classification: 'Dor moderada'},
    {min: 7, max: 10, classification: 'Dor intensa'},
];

export const PHQ9_RISK_FLAG = 'RISCO_SUICIDA';

export const STANDARD_FORM_TEMPLATES: readonly StandardFormTemplate[] = [
    {
        code: 'escala_eva',
        name: 'EVA — Escala Visual Analógica de dor',
        description: 'Intensidade da dor de 0 a 10, para acompanhar a evolução entre as sessões.',
        specialtyGroup: AiSpecialtyGroup.REABILITACAO,
        specialtyLabel: 'Fisioterapia',
        revision: 1,
        definition: {
            id: 'escala_eva',
            name: 'EVA — Escala Visual Analógica de dor',
            specialty: 'FISIOTERAPIA',
            category: 'ESCALA',
            sections: [
                {
                    id: 'sec_dor',
                    label: 'Dor',
                    order: 1,
                    fields: [
                        EVA_FIELD,
                        {id: 'local_dor', type: 'text', label: 'Local da dor', order: 2, required: false},
                    ],
                },
            ],
            scoring: {
                enabled: true,
                rules: [{id: 'eva_total', label: 'Intensidade da dor', ranges: EVA_RANGES}],
            },
        },
    },
    {
        code: 'escala_mrc',
        name: 'MRC — Força muscular (escore soma)',
        description: 'Força de 6 grupos musculares de cada lado, de 0 a 5 (total de 0 a 60).',
        specialtyGroup: AiSpecialtyGroup.REABILITACAO,
        specialtyLabel: 'Fisioterapia',
        revision: 1,
        definition: {
            id: 'escala_mrc',
            name: 'MRC — Força muscular (escore soma)',
            specialty: 'FISIOTERAPIA',
            category: 'ESCALA',
            sections: [
                {
                    id: 'sec_direito',
                    label: 'Lado direito',
                    order: 1,
                    fields: MRC_GROUPS.map((group, index) => ({
                        id: `${group.id}_d`,
                        type: 'select',
                        label: group.label,
                        order: index + 1,
                        required: true,
                        options: MRC_OPTIONS,
                        scoring: {weight: 1},
                        ui: {width: 'half'},
                    })),
                },
                {
                    id: 'sec_esquerdo',
                    label: 'Lado esquerdo',
                    order: 2,
                    fields: MRC_GROUPS.map((group, index) => ({
                        id: `${group.id}_e`,
                        type: 'select',
                        label: group.label,
                        order: index + 1,
                        required: true,
                        options: MRC_OPTIONS,
                        scoring: {weight: 1},
                        ui: {width: 'half'},
                    })),
                },
            ],
            scoring: {
                enabled: true,
                rules: [
                    {
                        id: 'mrc_total',
                        label: 'Escore soma MRC',
                        ranges: [
                            {min: 0, max: 35, classification: 'Fraqueza grave'},
                            {min: 36, max: 47, classification: 'Fraqueza significativa'},
                            {min: 48, max: 60, classification: 'Sem fraqueza significativa'},
                        ],
                    },
                ],
            },
        },
    },
    {
        code: 'escala_phq9',
        name: 'PHQ-9 — Questionário de saúde do paciente',
        description: 'Rastreio e acompanhamento de sintomas depressivos nas últimas 2 semanas.',
        specialtyGroup: AiSpecialtyGroup.SAUDE_MENTAL,
        specialtyLabel: 'Psicologia',
        revision: 1,
        definition: {
            id: 'escala_phq9',
            name: 'PHQ-9 — Questionário de saúde do paciente',
            specialty: 'PSICOLOGIA',
            category: 'ESCALA',
            sections: [
                {
                    id: 'sec_phq9',
                    label: 'Durante as últimas 2 semanas, com que frequência você foi incomodado(a) por qualquer um dos problemas abaixo?',
                    order: 1,
                    fields: [
                        frequencyItem('phq9_1', 1, 'Pouco interesse ou pouco prazer em fazer as coisas'),
                        frequencyItem('phq9_2', 2, 'Se sentir "para baixo", deprimido(a) ou sem perspectiva'),
                        frequencyItem(
                            'phq9_3',
                            3,
                            'Dificuldade para pegar no sono ou permanecer dormindo, ou dormir mais do que de costume'
                        ),
                        frequencyItem('phq9_4', 4, 'Se sentir cansado(a) ou com pouca energia'),
                        frequencyItem('phq9_5', 5, 'Falta de apetite ou comendo demais'),
                        frequencyItem(
                            'phq9_6',
                            6,
                            'Se sentir mal consigo mesmo(a), ou achar que você é um fracasso ou que decepcionou sua família ou você mesmo(a)'
                        ),
                        frequencyItem(
                            'phq9_7',
                            7,
                            'Dificuldade para se concentrar nas coisas, como ler o jornal ou ver televisão'
                        ),
                        frequencyItem(
                            'phq9_8',
                            8,
                            'Lentidão para se movimentar ou falar, a ponto das outras pessoas perceberem, ou o oposto: estar tão agitado(a) ou inquieto(a) que você fica andando de um lado para o outro muito mais do que de costume'
                        ),
                        {
                            ...frequencyItem(
                                'phq9_9',
                                9,
                                'Pensar em se ferir de alguma maneira ou que seria melhor estar morto(a)'
                            ),
                            scoring: {weight: 1, flagIfAtLeast: {min: 1, flag: PHQ9_RISK_FLAG}},
                        },
                    ],
                },
            ],
            scoring: {
                enabled: true,
                rules: [
                    {
                        id: 'phq9_total',
                        label: 'Gravidade dos sintomas depressivos',
                        ranges: [
                            {min: 0, max: 4, classification: 'Mínima'},
                            {min: 5, max: 9, classification: 'Leve'},
                            {min: 10, max: 14, classification: 'Moderada'},
                            {min: 15, max: 19, classification: 'Moderadamente grave'},
                            {min: 20, max: 27, classification: 'Grave'},
                        ],
                    },
                ],
            },
        },
    },
    {
        code: 'escala_gad7',
        name: 'GAD-7 — Transtorno de ansiedade generalizada',
        description: 'Rastreio e acompanhamento de sintomas ansiosos nas últimas 2 semanas.',
        specialtyGroup: AiSpecialtyGroup.SAUDE_MENTAL,
        specialtyLabel: 'Psicologia',
        revision: 1,
        definition: {
            id: 'escala_gad7',
            name: 'GAD-7 — Transtorno de ansiedade generalizada',
            specialty: 'PSICOLOGIA',
            category: 'ESCALA',
            sections: [
                {
                    id: 'sec_gad7',
                    label: 'Durante as últimas 2 semanas, com que frequência você foi incomodado(a) pelos problemas abaixo?',
                    order: 1,
                    fields: [
                        frequencyItem('gad7_1', 1, 'Sentir-se nervoso(a), ansioso(a) ou muito tenso(a)'),
                        frequencyItem('gad7_2', 2, 'Não ser capaz de impedir ou de controlar as preocupações'),
                        frequencyItem('gad7_3', 3, 'Preocupar-se muito com diversas coisas'),
                        frequencyItem('gad7_4', 4, 'Dificuldade para relaxar'),
                        frequencyItem('gad7_5', 5, 'Ficar tão agitado(a) que se torna difícil permanecer sentado(a)'),
                        frequencyItem('gad7_6', 6, 'Ficar facilmente aborrecido(a) ou irritado(a)'),
                        frequencyItem('gad7_7', 7, 'Sentir medo como se algo horrível fosse acontecer'),
                    ],
                },
            ],
            scoring: {
                enabled: true,
                rules: [
                    {
                        id: 'gad7_total',
                        label: 'Gravidade dos sintomas ansiosos',
                        ranges: [
                            {min: 0, max: 4, classification: 'Mínima'},
                            {min: 5, max: 9, classification: 'Leve'},
                            {min: 10, max: 14, classification: 'Moderada'},
                            {min: 15, max: 21, classification: 'Grave'},
                        ],
                    },
                ],
            },
        },
    },
    {
        code: 'reavaliacao_fisioterapeutica',
        name: 'Reavaliação Fisioterapêutica',
        description: 'Reavaliação periódica: dor, função e objetivos comparados à avaliação inicial.',
        specialtyGroup: AiSpecialtyGroup.REABILITACAO,
        specialtyLabel: 'Fisioterapia',
        revision: 2,
        definition: {
            id: 'reavaliacao_fisioterapeutica',
            name: 'Reavaliação Fisioterapêutica',
            specialty: 'FISIOTERAPIA',
            category: 'AVALIACAO',
            metadata: {revision: 2},
            sections: [
                {
                    id: 'sec_dor',
                    label: 'Dor',
                    order: 1,
                    fields: [
                        EVA_FIELD,
                        {id: 'local_dor', type: 'text', label: 'Local da dor', order: 2},
                        MAPA_DOR_FIELD(3),
                    ],
                },
                {
                    id: 'sec_funcao',
                    label: 'Função',
                    order: 2,
                    fields: [
                        {id: 'limitacao_funcional', type: 'textarea', label: 'Limitações funcionais atuais', order: 1},
                        {
                            id: 'forca_muscular',
                            type: 'select',
                            label: 'Força muscular global (MRC)',
                            order: 3,
                            options: MRC_OPTIONS.map(({value, label}) => ({value, label})),
                        },
                        ADM_FIELD(4),
                        FORCA_FIELD(5),
                        TESTES_ESPECIAIS_FIELD(6),
                    ],
                },
                {
                    id: 'sec_objetivos',
                    label: 'Objetivos',
                    order: 3,
                    fields: [
                        {
                            id: 'objetivos_atingidos',
                            type: 'select',
                            label: 'Objetivos da avaliação inicial',
                            order: 1,
                            options: [
                                {value: 'atingidos', label: 'Atingidos'},
                                {value: 'parcialmente', label: 'Parcialmente atingidos'},
                                {value: 'nao_atingidos', label: 'Não atingidos'},
                            ],
                        },
                        {id: 'conduta', type: 'textarea', label: 'Conduta a partir de agora', order: 2},
                    ],
                },
            ],
            scoring: {
                enabled: true,
                rules: [{id: 'eva_total', label: 'Intensidade da dor', ranges: EVA_RANGES}],
            },
        },
    },
    {
        code: 'avaliacao_fisioterapeutica_inicial',
        name: 'Avaliação Fisioterapêutica Inicial',
        description:
            'Primeira avaliação: dor no mapa corporal, goniometria, força por grupo, testes especiais, diagnóstico e objetivos.',
        specialtyGroup: AiSpecialtyGroup.REABILITACAO,
        specialtyLabel: 'Fisioterapia',
        revision: 2,
        definition: {
            id: 'avaliacao_fisioterapeutica_inicial',
            name: 'Avaliação Fisioterapêutica Inicial',
            specialty: 'FISIOTERAPIA',
            category: 'AVALIACAO',
            metadata: {revision: 2},
            sections: [
                {
                    id: 'sec_queixa',
                    label: 'Queixa e história',
                    order: 1,
                    fields: [
                        {id: 'queixa_principal', type: 'textarea', label: 'Queixa principal', order: 1, required: true},
                        {id: 'diagnostico_medico', type: 'text', label: 'Diagnóstico médico (CID)', order: 2},
                        {id: 'historia', type: 'textarea', label: 'História da condição atual', order: 3},
                    ],
                },
                {
                    id: 'sec_dor',
                    label: 'Dor',
                    order: 2,
                    fields: [EVA_FIELD, MAPA_DOR_FIELD(2)],
                },
                {id: 'sec_adm', label: 'Amplitude de movimento', order: 3, fields: [ADM_FIELD(1)]},
                {id: 'sec_forca', label: 'Força muscular', order: 4, fields: [FORCA_FIELD(1)]},
                {id: 'sec_testes', label: 'Testes especiais', order: 5, fields: [TESTES_ESPECIAIS_FIELD(1)]},
                {
                    id: 'sec_funcao',
                    label: 'Função',
                    order: 6,
                    fields: [
                        {id: 'limitacao_funcional', type: 'textarea', label: 'Limitações funcionais', order: 1},
                        {
                            id: 'testes_funcionais',
                            type: 'textarea',
                            label: 'Testes funcionais',
                            order: 2,
                            placeholder: 'Ex.: TUG, sentar e levantar em 30 s, marcha',
                        },
                    ],
                },
                {
                    id: 'sec_objetivos',
                    label: 'Diagnóstico fisioterapêutico e objetivos',
                    order: 7,
                    fields: [
                        {
                            id: 'diagnostico_fisioterapeutico',
                            type: 'textarea',
                            label: 'Diagnóstico fisioterapêutico',
                            order: 1,
                            required: true,
                        },
                        {id: 'objetivos_tratamento', type: 'textarea', label: 'Objetivos do tratamento', order: 2},
                        {
                            id: 'frequencia_sessoes',
                            type: 'select',
                            label: 'Frequência de sessões sugerida',
                            order: 3,
                            options: SESSION_FREQUENCY_OPTIONS,
                        },
                        {
                            id: 'total_sessoes',
                            type: 'number',
                            label: 'Número de sessões previsto',
                            order: 4,
                            validation: {min: 1, max: 100},
                        },
                    ],
                },
            ],
            scoring: {
                enabled: true,
                rules: [{id: 'eva_total', label: 'Intensidade da dor', ranges: EVA_RANGES}],
            },
        },
    },
    {
        code: 'evolucao_sessao_fisioterapia',
        name: 'Evolução de Sessão — Fisioterapia',
        description: 'Registro rápido da sessão: EVA do dia, condutas, resposta e exercícios domiciliares.',
        specialtyGroup: AiSpecialtyGroup.REABILITACAO,
        specialtyLabel: 'Fisioterapia',
        revision: 1,
        definition: {
            id: 'evolucao_sessao_fisioterapia',
            name: 'Evolução de Sessão — Fisioterapia',
            specialty: 'FISIOTERAPIA',
            category: 'EVOLUCAO',
            metadata: {revision: 1},
            sections: [
                {
                    id: 'sec_sessao',
                    label: 'Sessão',
                    order: 1,
                    fields: [
                        {...EVA_FIELD, label: 'EVA do dia (0 = sem dor, 10 = pior dor imaginável)'},
                        {
                            id: 'condutas',
                            type: 'multiselect',
                            label: 'Condutas realizadas',
                            order: 2,
                            required: true,
                            options: PHYSIO_CONDUCT_OPTIONS,
                        },
                        {
                            id: 'resposta',
                            type: 'radio',
                            label: 'Resposta ao tratamento',
                            order: 3,
                            options: [
                                {value: 'melhora', label: 'Melhora'},
                                {value: 'igual', label: 'Sem mudança'},
                                {value: 'piora', label: 'Piora'},
                            ],
                        },
                        {id: 'observacoes', type: 'textarea', label: 'Observações da sessão', order: 4},
                        {id: 'exercicios_domiciliares', type: 'textarea', label: 'Exercícios domiciliares', order: 5},
                    ],
                },
            ],
            scoring: {
                enabled: true,
                rules: [{id: 'eva_total', label: 'Intensidade da dor', ranges: EVA_RANGES}],
            },
        },
    },
];
