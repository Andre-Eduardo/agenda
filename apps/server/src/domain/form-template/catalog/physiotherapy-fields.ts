/**
 * Campos estruturados da fisioterapia (F20): goniometria, força muscular (MRC), testes especiais e
 * mapa corporal da dor. As respostas ficam em `valueJson` como listas de linhas; este módulo define
 * os presets, valida a forma das linhas e extrai os números que vão para o FormFieldIndex.
 *
 * Valores de referência da goniometria: Marques, A. P. "Manual de goniometria" (amplitudes ativas
 * normais em graus). Conferir com a literatura antes de mudar.
 */

export type GoniometryMovementPreset = {id: string; label: string; reference: number};
export type GoniometryJointPreset = {
    id: string;
    label: string;
    bilateral: boolean;
    movements: GoniometryMovementPreset[];
};

export const GONIOMETRY_PRESETS: readonly GoniometryJointPreset[] = [
    {
        id: 'ombro',
        label: 'Ombro',
        bilateral: true,
        movements: [
            {id: 'flexao', label: 'Flexão', reference: 180},
            {id: 'extensao', label: 'Extensão', reference: 45},
            {id: 'abducao', label: 'Abdução', reference: 180},
            {id: 'aducao', label: 'Adução', reference: 40},
            {id: 'rotacao_interna', label: 'Rotação interna', reference: 90},
            {id: 'rotacao_externa', label: 'Rotação externa', reference: 90},
        ],
    },
    {
        id: 'cotovelo',
        label: 'Cotovelo e antebraço',
        bilateral: true,
        movements: [
            {id: 'flexao', label: 'Flexão', reference: 145},
            {id: 'pronacao', label: 'Pronação', reference: 90},
            {id: 'supinacao', label: 'Supinação', reference: 90},
        ],
    },
    {
        id: 'punho',
        label: 'Punho',
        bilateral: true,
        movements: [
            {id: 'flexao', label: 'Flexão', reference: 90},
            {id: 'extensao', label: 'Extensão', reference: 70},
            {id: 'desvio_radial', label: 'Desvio radial', reference: 25},
            {id: 'desvio_ulnar', label: 'Desvio ulnar', reference: 45},
        ],
    },
    {
        id: 'quadril',
        label: 'Quadril',
        bilateral: true,
        movements: [
            {id: 'flexao', label: 'Flexão', reference: 125},
            {id: 'extensao', label: 'Extensão', reference: 10},
            {id: 'abducao', label: 'Abdução', reference: 45},
            {id: 'aducao', label: 'Adução', reference: 15},
            {id: 'rotacao_interna', label: 'Rotação interna', reference: 45},
            {id: 'rotacao_externa', label: 'Rotação externa', reference: 45},
        ],
    },
    {
        id: 'joelho',
        label: 'Joelho',
        bilateral: true,
        movements: [{id: 'flexao', label: 'Flexão', reference: 140}],
    },
    {
        id: 'tornozelo',
        label: 'Tornozelo',
        bilateral: true,
        movements: [
            {id: 'dorsiflexao', label: 'Dorsiflexão', reference: 20},
            {id: 'plantiflexao', label: 'Plantiflexão', reference: 45},
            {id: 'inversao', label: 'Inversão', reference: 40},
            {id: 'eversao', label: 'Eversão', reference: 20},
        ],
    },
    {
        id: 'coluna_cervical',
        label: 'Coluna cervical',
        bilateral: false,
        movements: [
            {id: 'flexao', label: 'Flexão', reference: 65},
            {id: 'extensao', label: 'Extensão', reference: 50},
            {id: 'flexao_lateral', label: 'Flexão lateral', reference: 40},
            {id: 'rotacao', label: 'Rotação', reference: 55},
        ],
    },
    {
        id: 'coluna_lombar',
        label: 'Coluna toracolombar',
        bilateral: false,
        movements: [
            {id: 'flexao', label: 'Flexão', reference: 95},
            {id: 'extensao', label: 'Extensão', reference: 35},
            {id: 'flexao_lateral', label: 'Flexão lateral', reference: 40},
            {id: 'rotacao', label: 'Rotação', reference: 35},
        ],
    },
];

export const MUSCLE_GROUP_PRESETS: ReadonlyArray<{id: string; label: string}> = [
    {id: 'flexores_ombro', label: 'Flexores do ombro'},
    {id: 'abdutores_ombro', label: 'Abdutores do ombro'},
    {id: 'rotadores_externos_ombro', label: 'Rotadores externos do ombro'},
    {id: 'flexores_cotovelo', label: 'Flexores do cotovelo'},
    {id: 'extensores_cotovelo', label: 'Extensores do cotovelo'},
    {id: 'extensores_punho', label: 'Extensores do punho'},
    {id: 'preensao', label: 'Preensão palmar'},
    {id: 'flexores_quadril', label: 'Flexores do quadril'},
    {id: 'extensores_quadril', label: 'Extensores do quadril'},
    {id: 'abdutores_quadril', label: 'Abdutores do quadril'},
    {id: 'extensores_joelho', label: 'Extensores do joelho'},
    {id: 'flexores_joelho', label: 'Flexores do joelho'},
    {id: 'dorsiflexores_tornozelo', label: 'Dorsiflexores do tornozelo'},
    {id: 'plantiflexores_tornozelo', label: 'Plantiflexores do tornozelo'},
    {id: 'extensores_tronco', label: 'Extensores do tronco'},
    {id: 'abdominais', label: 'Abdominais'},
];

export const SPECIAL_TEST_PRESETS: ReadonlyArray<{region: string; label: string; tests: string[]}> = [
    {region: 'ombro', label: 'Ombro', tests: ['Neer', 'Hawkins-Kennedy', 'Jobe', 'Speed', 'Yergason', 'Apreensão']},
    {
        region: 'cotovelo_punho',
        label: 'Cotovelo, punho e mão',
        tests: ['Cozen', 'Mill', 'Phalen', 'Tinel', 'Finkelstein'],
    },
    {region: 'coluna_cervical', label: 'Coluna cervical', tests: ['Spurling', 'Distração cervical']},
    {region: 'coluna_lombar', label: 'Coluna lombar', tests: ['Lasègue', 'Slump', 'Schober']},
    {region: 'quadril', label: 'Quadril', tests: ['Patrick (FABER)', 'Thomas', 'Trendelenburg']},
    {region: 'joelho', label: 'Joelho', tests: ['Lachman', 'Gaveta anterior', 'Gaveta posterior', 'McMurray', 'Apley']},
    {region: 'tornozelo', label: 'Tornozelo e pé', tests: ['Gaveta anterior do tornozelo', 'Thompson']},
];

export type BodyView = 'front' | 'back';

export const BODY_REGIONS: ReadonlyArray<{id: string; label: string; view: BodyView}> = [
    {id: 'cabeca', label: 'Cabeça', view: 'front'},
    {id: 'pescoco', label: 'Pescoço', view: 'front'},
    {id: 'ombro_d', label: 'Ombro direito', view: 'front'},
    {id: 'ombro_e', label: 'Ombro esquerdo', view: 'front'},
    {id: 'torax', label: 'Tórax', view: 'front'},
    {id: 'abdome', label: 'Abdome', view: 'front'},
    {id: 'braco_d', label: 'Braço direito', view: 'front'},
    {id: 'braco_e', label: 'Braço esquerdo', view: 'front'},
    {id: 'antebraco_d', label: 'Antebraço direito', view: 'front'},
    {id: 'antebraco_e', label: 'Antebraço esquerdo', view: 'front'},
    {id: 'mao_d', label: 'Punho e mão direitos', view: 'front'},
    {id: 'mao_e', label: 'Punho e mão esquerdos', view: 'front'},
    {id: 'quadril_d', label: 'Quadril direito', view: 'front'},
    {id: 'quadril_e', label: 'Quadril esquerdo', view: 'front'},
    {id: 'coxa_d', label: 'Coxa direita', view: 'front'},
    {id: 'coxa_e', label: 'Coxa esquerda', view: 'front'},
    {id: 'joelho_d', label: 'Joelho direito', view: 'front'},
    {id: 'joelho_e', label: 'Joelho esquerdo', view: 'front'},
    {id: 'perna_d', label: 'Perna direita', view: 'front'},
    {id: 'perna_e', label: 'Perna esquerda', view: 'front'},
    {id: 'pe_d', label: 'Tornozelo e pé direitos', view: 'front'},
    {id: 'pe_e', label: 'Tornozelo e pé esquerdos', view: 'front'},
    {id: 'cervical', label: 'Coluna cervical', view: 'back'},
    {id: 'escapula_d', label: 'Escápula direita', view: 'back'},
    {id: 'escapula_e', label: 'Escápula esquerda', view: 'back'},
    {id: 'toracica', label: 'Coluna torácica', view: 'back'},
    {id: 'lombar', label: 'Coluna lombar', view: 'back'},
    {id: 'gluteo_d', label: 'Glúteo direito', view: 'back'},
    {id: 'gluteo_e', label: 'Glúteo esquerdo', view: 'back'},
    {id: 'posterior_coxa_d', label: 'Posterior da coxa direita', view: 'back'},
    {id: 'posterior_coxa_e', label: 'Posterior da coxa esquerda', view: 'back'},
    {id: 'panturrilha_d', label: 'Panturrilha direita', view: 'back'},
    {id: 'panturrilha_e', label: 'Panturrilha esquerda', view: 'back'},
];

export const PAIN_TYPES: ReadonlyArray<{id: string; label: string}> = [
    {id: 'pontada', label: 'Pontada'},
    {id: 'queimacao', label: 'Queimação'},
    {id: 'latejante', label: 'Latejante'},
    {id: 'choque', label: 'Choque'},
    {id: 'formigamento', label: 'Formigamento'},
    {id: 'peso', label: 'Peso ou cansaço'},
    {id: 'difusa', label: 'Difusa'},
];

export const BODY_SIDES = ['D', 'E', 'BILATERAL', 'NA'] as const;
export type BodySide = (typeof BODY_SIDES)[number];

export const SPECIAL_TEST_RESULTS = ['POSITIVE', 'NEGATIVE', 'INCONCLUSIVE'] as const;
export type SpecialTestResult = (typeof SPECIAL_TEST_RESULTS)[number];

export type GoniometryRow = {
    joint: string;
    movement: string;
    side: BodySide;
    degrees: number;
    reference: number | null;
};
export type MuscleStrengthRow = {group: string; side: BodySide; grade: number};
export type SpecialTestRow = {test: string; side: BodySide; result: SpecialTestResult; note: string | null};
export type BodyMapRow = {region: string; intensity: number; painType: string | null};

export type StructuredFieldType = 'goniometry' | 'muscle_strength' | 'special_tests' | 'body_map';

export const STRUCTURED_FIELD_TYPES: readonly StructuredFieldType[] = [
    'goniometry',
    'muscle_strength',
    'special_tests',
    'body_map',
];

export function isStructuredFieldType(type: string): type is StructuredFieldType {
    return STRUCTURED_FIELD_TYPES.some((structured) => structured === type);
}

/** Medida numérica extraída de um campo estruturado, indexada como `<campo>.<chave>`. */
export type StructuredMeasurement = {key: string; label: string; value: number};

type ParseResult<T> = {rows: T[]; errors: string[]};

function isObject(value: unknown): value is {[key: string]: unknown} {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readString(row: {[key: string]: unknown}, key: string): string | null {
    const value = row[key];

    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readNumber(row: {[key: string]: unknown}, key: string): number | null {
    const value = row[key];

    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readSide(row: {[key: string]: unknown}): BodySide | null {
    const value = row.side ?? 'NA';

    return BODY_SIDES.find((side) => side === value) ?? null;
}

function parseRows<T>(
    value: unknown,
    parseRow: (row: {[key: string]: unknown}, index: number) => T | string
): ParseResult<T> {
    if (!Array.isArray(value)) return {rows: [], errors: ['must be a list of rows']};

    const rows: T[] = [];
    const errors: string[] = [];

    value.forEach((raw: unknown, index) => {
        if (!isObject(raw)) {
            errors.push(`row ${index + 1} must be an object`);

            return;
        }

        const parsed = parseRow(raw, index);

        if (typeof parsed === 'string') errors.push(`row ${index + 1}: ${parsed}`);
        else rows.push(parsed);
    });

    return {rows, errors};
}

export function parseGoniometry(value: unknown): ParseResult<GoniometryRow> {
    return parseRows(value, (row) => {
        const joint = readString(row, 'joint');
        const movement = readString(row, 'movement');
        const side = readSide(row);
        const degrees = readNumber(row, 'degrees');
        const reference = readNumber(row, 'reference');

        if (joint === null || movement === null) return 'joint and movement are required';

        if (side === null) return `side must be one of ${BODY_SIDES.join(', ')}`;

        if (degrees === null || degrees < 0 || degrees > 360) return 'degrees must be between 0 and 360';

        return {joint, movement, side, degrees, reference};
    });
}

export function parseMuscleStrength(value: unknown): ParseResult<MuscleStrengthRow> {
    return parseRows(value, (row) => {
        const group = readString(row, 'group');
        const side = readSide(row);
        const grade = readNumber(row, 'grade');

        if (group === null) return 'group is required';

        if (side === null) return `side must be one of ${BODY_SIDES.join(', ')}`;

        if (grade === null || !Number.isInteger(grade) || grade < 0 || grade > 5) return 'grade must be 0 to 5';

        return {group, side, grade};
    });
}

export function parseSpecialTests(value: unknown): ParseResult<SpecialTestRow> {
    return parseRows(value, (row) => {
        const test = readString(row, 'test');
        const side = readSide(row);
        const result = SPECIAL_TEST_RESULTS.find((candidate) => candidate === row.result);

        if (test === null) return 'test is required';

        if (side === null) return `side must be one of ${BODY_SIDES.join(', ')}`;

        if (result === undefined) return `result must be one of ${SPECIAL_TEST_RESULTS.join(', ')}`;

        return {test, side, result, note: readString(row, 'note')};
    });
}

export function parseBodyMap(value: unknown): ParseResult<BodyMapRow> {
    return parseRows(value, (row) => {
        const region = readString(row, 'region');
        const intensity = readNumber(row, 'intensity');
        const painType = readString(row, 'painType');

        if (region === null || !BODY_REGIONS.some((known) => known.id === region)) return 'unknown body region';

        if (intensity === null || !Number.isInteger(intensity) || intensity < 0 || intensity > 10) {
            return 'intensity must be 0 to 10';
        }

        if (painType !== null && !PAIN_TYPES.some((known) => known.id === painType)) return 'unknown pain type';

        return {region, intensity, painType};
    });
}

const STRUCTURED_VALIDATORS: Readonly<{[type in StructuredFieldType]: (value: unknown) => string[]}> = {
    goniometry: (value) => parseGoniometry(value).errors,
    muscle_strength: (value) => parseMuscleStrength(value).errors,
    special_tests: (value) => parseSpecialTests(value).errors,
    body_map: (value) => parseBodyMap(value).errors,
};

/** Erros de forma da resposta de um campo estruturado (lista vazia = válido). */
export function validateStructuredValue(type: StructuredFieldType, value: unknown): string[] {
    return STRUCTURED_VALIDATORS[type](value);
}

const SIDE_LABEL: Readonly<{[side in BodySide]: string}> = {D: 'D', E: 'E', BILATERAL: 'bilateral', NA: ''};

function labelWithSide(label: string, side: BodySide): string {
    const suffix = SIDE_LABEL[side];

    return suffix === '' ? label : `${label} ${suffix}`;
}

function jointLabel(joint: string, movement: string): string {
    const preset = GONIOMETRY_PRESETS.find((candidate) => candidate.id === joint);
    const movementPreset = preset?.movements.find((candidate) => candidate.id === movement);

    return `${preset?.label ?? joint} — ${movementPreset?.label ?? movement}`;
}

function muscleLabel(group: string): string {
    return MUSCLE_GROUP_PRESETS.find((candidate) => candidate.id === group)?.label ?? group;
}

function keyPart(value: string): string {
    return value
        .normalize('NFD')
        .replaceAll(/\p{Diacritic}/gu, '')
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, '_')
        .replaceAll(/^_|_$/g, '');
}

const STRUCTURED_MEASUREMENTS: Readonly<{[type in StructuredFieldType]: (value: unknown) => StructuredMeasurement[]}> =
    {
        goniometry: (value) =>
            parseGoniometry(value).rows.map((row) => ({
                key: `${keyPart(row.joint)}_${keyPart(row.movement)}_${row.side.toLowerCase()}`,
                label: labelWithSide(jointLabel(row.joint, row.movement), row.side),
                value: row.degrees,
            })),
        muscle_strength: (value) =>
            parseMuscleStrength(value).rows.map((row) => ({
                key: `${keyPart(row.group)}_${row.side.toLowerCase()}`,
                label: labelWithSide(muscleLabel(row.group), row.side),
                value: row.grade,
            })),
        body_map: (value) => {
            const {rows} = parseBodyMap(value);

            if (rows.length === 0) return [];

            return [
                {
                    key: 'max_intensity',
                    label: 'Maior intensidade de dor no mapa',
                    value: Math.max(...rows.map((row) => row.intensity)),
                },
            ];
        },
        special_tests: () => [],
    };

/**
 * Números comparáveis entre sessões: graus por articulação/movimento/lado, grau MRC por grupo/lado
 * e a maior intensidade marcada no mapa corporal.
 */
export function structuredMeasurements(type: StructuredFieldType, value: unknown): StructuredMeasurement[] {
    return STRUCTURED_MEASUREMENTS[type](value);
}
