import {useState, type KeyboardEvent, type ReactNode, type SVGProps} from 'react';
import {useGetPhysiotherapyPresets, type BodyRegion, type PhysiotherapyPresets} from '@agenda-app/client';
import {Plus, Trash2} from 'lucide-react';
import {z} from 'zod';
import {Button} from '@/components/ui/componentes/button';
import {Input} from '@/components/ui/componentes/input';
import {NativeSelect} from '@/components/ui/componentes/native-select';
import {css, cx} from '@/styled-system/css';
import type {FormAnswer, FormFieldDefinition, StructuredFieldType} from './formDefinition';

/**
 * Campos estruturados da fisioterapia (F20): goniometria, força por grupo (MRC), testes especiais e
 * mapa corporal da dor. Os presets (articulações, grupos, testes, regiões) vêm do servidor; aqui
 * fica só o desenho do mapa.
 */

const SIDES = [
    {value: 'D', label: 'Direito'},
    {value: 'E', label: 'Esquerdo'},
    {value: 'BILATERAL', label: 'Bilateral'},
    {value: 'NA', label: 'Não se aplica'},
] as const;

const sideSchema = z.enum(['D', 'E', 'BILATERAL', 'NA']);

type Side = z.infer<typeof sideSchema>;

const RESULTS = [
    {value: 'POSITIVE', label: 'Positivo'},
    {value: 'NEGATIVE', label: 'Negativo'},
    {value: 'INCONCLUSIVE', label: 'Inconclusivo'},
] as const;

const goniometryRowSchema = z.object({
    joint: z.string(),
    movement: z.string(),
    side: sideSchema.default('NA'),
    degrees: z.number(),
    reference: z.number().nullish(),
});
const strengthRowSchema = z.object({group: z.string(), side: sideSchema.default('NA'), grade: z.number()});
const specialTestRowSchema = z.object({
    test: z.string(),
    side: sideSchema.default('NA'),
    result: z.enum(['POSITIVE', 'NEGATIVE', 'INCONCLUSIVE']),
    note: z.string().nullish(),
});
const bodyMapRowSchema = z.object({region: z.string(), intensity: z.number(), painType: z.string().nullish()});

type GoniometryRow = z.infer<typeof goniometryRowSchema>;
type StrengthRow = z.infer<typeof strengthRowSchema>;
type SpecialTestRow = z.infer<typeof specialTestRowSchema>;
type BodyMapRow = z.infer<typeof bodyMapRowSchema>;

function rowsOf<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, answer: FormAnswer | undefined): T[] {
    const result = z.array(schema).safeParse(answer?.valueJson ?? []);

    return result.success ? result.data : [];
}

// ── Estilos ────────────────────────────────────────────────────────────────────

const stack = css({display: 'flex', flexDirection: 'column', gap: '2'});
const rowLine = css({display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2'});
const rowText = css({flex: '1', minW: '0', fontSize: 'sm', color: 'text.primary'});
const rowMeta = css({fontSize: 'xs', color: 'text.secondary'});
const mono = css({fontFamily: 'mono', fontVariantNumeric: 'tabular-nums'});
const adder = css({
    display: 'grid',
    gridTemplateColumns: {base: '1fr', md: 'repeat(auto-fit, minmax(140px, 1fr))'},
    gap: '2',
    alignItems: 'end',
    p: '3',
    borderWidth: '1px',
    borderStyle: 'dashed',
    borderColor: 'border',
    rounded: 'md',
});
const empty = css({fontSize: 'sm', color: 'text.tertiary'});
const icon14 = css({w: '3.5', h: '3.5'});
const smallInput = css({maxW: '24'});
const deficit = css({color: 'warning'});
const positive = css({color: 'danger', fontWeight: 'medium'});

function sideLabel(side: Side): string {
    return side === 'NA' ? '' : (SIDES.find((s) => s.value === side)?.label ?? side);
}

function RemoveButton({label, onClick}: {label: string; onClick: () => void}) {
    return (
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick}>
            <Trash2 className={icon14} />
        </Button>
    );
}

function SideSelect({value, onChange, label}: {value: Side; onChange: (side: Side) => void; label: string}) {
    return (
        <NativeSelect
            aria-label={label}
            value={value}
            onChange={(e) => {
                const parsed = sideSchema.safeParse(e.target.value);

                if (parsed.success) onChange(parsed.data);
            }}
        >
            {SIDES.map((side) => (
                <option key={side.value} value={side.value}>
                    {side.label}
                </option>
            ))}
        </NativeSelect>
    );
}

// ── Goniometria ────────────────────────────────────────────────────────────────

function jointNames(presets: PhysiotherapyPresets | undefined, row: GoniometryRow) {
    const joint = presets?.goniometry.find((j) => j.id === row.joint);
    const movement = joint?.movements.find((m) => m.id === row.movement);

    return {joint: joint?.label ?? row.joint, movement: movement?.label ?? row.movement};
}

function GoniometryRowText({row, presets}: {row: GoniometryRow; presets: PhysiotherapyPresets | undefined}) {
    const names = jointNames(presets, row);
    const reference = row.reference ?? null;
    const below = reference !== null && row.degrees < reference;

    return (
        <span className={rowText}>
            {names.joint} — {names.movement} {sideLabel(row.side)}:{' '}
            <span className={cx(mono, below && deficit)}>{row.degrees}°</span>
            {reference !== null && <span className={rowMeta}> (referência {reference}°)</span>}
        </span>
    );
}

function GoniometryInput({field, answer, onChange, presets}: StructuredInputProps) {
    const rows = rowsOf(goniometryRowSchema, answer);
    const joints = presets?.goniometry ?? [];
    const [jointId, setJointId] = useState('');
    const [movementId, setMovementId] = useState('');
    const [side, setSide] = useState<Side>('D');
    const [degrees, setDegrees] = useState('');
    const joint = joints.find((j) => j.id === jointId);
    const movement = joint?.movements.find((m) => m.id === movementId);
    const emit = (next: GoniometryRow[]) => onChange({fieldId: field.id, valueJson: next});

    const add = () => {
        if (!joint || !movement || degrees === '') return;

        emit([
            ...rows,
            {
                joint: joint.id,
                movement: movement.id,
                side: joint.bilateral ? side : 'NA',
                degrees: Number(degrees),
                reference: movement.reference,
            },
        ]);
        setDegrees('');
    };

    return (
        <div className={stack}>
            {rows.length === 0 && <span className={empty}>Nenhuma medida.</span>}
            {rows.map((row, index) => (
                <div key={`${row.joint}-${row.movement}-${row.side}-${index}`} className={rowLine}>
                    <GoniometryRowText row={row} presets={presets} />
                    <RemoveButton label="Remover medida" onClick={() => emit(rows.filter((_, i) => i !== index))} />
                </div>
            ))}
            <div className={adder}>
                <NativeSelect
                    aria-label="Articulação"
                    value={jointId}
                    onChange={(e) => {
                        setJointId(e.target.value);
                        setMovementId('');
                    }}
                >
                    <option value="">Articulação…</option>
                    {joints.map((j) => (
                        <option key={j.id} value={j.id}>
                            {j.label}
                        </option>
                    ))}
                </NativeSelect>
                <NativeSelect
                    aria-label="Movimento"
                    value={movementId}
                    disabled={!joint}
                    onChange={(e) => setMovementId(e.target.value)}
                >
                    <option value="">Movimento…</option>
                    {joint?.movements.map((m) => (
                        <option key={m.id} value={m.id}>
                            {m.label} (ref. {m.reference}°)
                        </option>
                    ))}
                </NativeSelect>
                {joint?.bilateral !== false && <SideSelect label="Lado da medida" value={side} onChange={setSide} />}
                <Input
                    aria-label="Graus medidos"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={360}
                    placeholder="Graus"
                    className={mono}
                    value={degrees}
                    onChange={(e) => setDegrees(e.target.value)}
                />
                <Button type="button" variant="outline" onClick={add} disabled={!movement || degrees === ''}>
                    <Plus className={icon14} />
                    Adicionar medida
                </Button>
            </div>
        </div>
    );
}

// ── Força (MRC) ────────────────────────────────────────────────────────────────

function groupLabel(presets: PhysiotherapyPresets | undefined, group: string): string {
    return presets?.muscleGroups.find((g) => g.id === group)?.label ?? group;
}

function MuscleStrengthInput({field, answer, onChange, presets}: StructuredInputProps) {
    const rows = rowsOf(strengthRowSchema, answer);
    const [group, setGroup] = useState('');
    const [side, setSide] = useState<Side>('D');
    const [grade, setGrade] = useState('');
    const emit = (next: StrengthRow[]) => onChange({fieldId: field.id, valueJson: next});

    return (
        <div className={stack}>
            {rows.length === 0 && <span className={empty}>Nenhum grupo avaliado.</span>}
            {rows.map((row, index) => (
                <div key={`${row.group}-${row.side}-${index}`} className={rowLine}>
                    <span className={rowText}>
                        {groupLabel(presets, row.group)} {sideLabel(row.side)}:{' '}
                        <span className={cx(mono, row.grade < 5 && deficit)}>{row.grade}/5</span>
                    </span>
                    <RemoveButton label="Remover grupo" onClick={() => emit(rows.filter((_, i) => i !== index))} />
                </div>
            ))}
            <div className={adder}>
                <NativeSelect aria-label="Grupo muscular" value={group} onChange={(e) => setGroup(e.target.value)}>
                    <option value="">Grupo muscular…</option>
                    {presets?.muscleGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                            {g.label}
                        </option>
                    ))}
                </NativeSelect>
                <SideSelect label="Lado do grupo" value={side} onChange={setSide} />
                <NativeSelect aria-label="Grau MRC" value={grade} onChange={(e) => setGrade(e.target.value)}>
                    <option value="">Grau…</option>
                    {[0, 1, 2, 3, 4, 5].map((g) => (
                        <option key={g} value={g}>
                            {g}
                        </option>
                    ))}
                </NativeSelect>
                <Button
                    type="button"
                    variant="outline"
                    disabled={group === '' || grade === ''}
                    onClick={() => {
                        emit([...rows, {group, side, grade: Number(grade)}]);
                        setGrade('');
                    }}
                >
                    <Plus className={icon14} />
                    Adicionar grupo
                </Button>
            </div>
        </div>
    );
}

// ── Testes especiais ───────────────────────────────────────────────────────────

function resultLabel(result: SpecialTestRow['result']): string {
    return RESULTS.find((r) => r.value === result)?.label ?? result;
}

function SpecialTestsInput({field, answer, onChange, presets}: StructuredInputProps) {
    const rows = rowsOf(specialTestRowSchema, answer);
    const [region, setRegion] = useState('');
    const [test, setTest] = useState('');
    const [side, setSide] = useState<Side>('D');
    const [result, setResult] = useState<SpecialTestRow['result']>('POSITIVE');
    const tests = presets?.specialTests.find((r) => r.region === region)?.tests ?? [];
    const emit = (next: SpecialTestRow[]) => onChange({fieldId: field.id, valueJson: next});

    return (
        <div className={stack}>
            {rows.length === 0 && <span className={empty}>Nenhum teste registrado.</span>}
            {rows.map((row, index) => (
                <div key={`${row.test}-${row.side}-${index}`} className={rowLine}>
                    <span className={rowText}>
                        {row.test} {sideLabel(row.side)}:{' '}
                        <span className={cx(row.result === 'POSITIVE' && positive)}>{resultLabel(row.result)}</span>
                        {row.note && <span className={rowMeta}> — {row.note}</span>}
                    </span>
                    <RemoveButton label="Remover teste" onClick={() => emit(rows.filter((_, i) => i !== index))} />
                </div>
            ))}
            <div className={adder}>
                <NativeSelect
                    aria-label="Região do teste"
                    value={region}
                    onChange={(e) => {
                        setRegion(e.target.value);
                        setTest('');
                    }}
                >
                    <option value="">Região…</option>
                    {presets?.specialTests.map((r) => (
                        <option key={r.region} value={r.region}>
                            {r.label}
                        </option>
                    ))}
                </NativeSelect>
                <NativeSelect
                    aria-label="Teste"
                    value={test}
                    disabled={region === ''}
                    onChange={(e) => setTest(e.target.value)}
                >
                    <option value="">Teste…</option>
                    {tests.map((t) => (
                        <option key={t} value={t}>
                            {t}
                        </option>
                    ))}
                </NativeSelect>
                <SideSelect label="Lado do teste" value={side} onChange={setSide} />
                <NativeSelect
                    aria-label="Resultado do teste"
                    value={result}
                    onChange={(e) => {
                        const found = RESULTS.find((r) => r.value === e.target.value);

                        if (found) setResult(found.value);
                    }}
                >
                    {RESULTS.map((r) => (
                        <option key={r.value} value={r.value}>
                            {r.label}
                        </option>
                    ))}
                </NativeSelect>
                <Button
                    type="button"
                    variant="outline"
                    disabled={test === ''}
                    onClick={() => {
                        emit([...rows, {test, side, result, note: null}]);
                        setTest('');
                    }}
                >
                    <Plus className={icon14} />
                    Adicionar teste
                </Button>
            </div>
        </div>
    );
}

// ── Mapa corporal ──────────────────────────────────────────────────────────────

type Shape =
    | {kind: 'rect'; x: number; y: number; w: number; h: number}
    | {kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number};

/**
 * Desenho das regiões (viewBox 120 × 250). Na vista de frente o lado direito do paciente fica à
 * esquerda de quem olha; na de costas, à direita.
 */
const REGION_SHAPES: Readonly<Partial<Record<string, Shape>>> = {
    cabeca: {kind: 'ellipse', cx: 60, cy: 18, rx: 12, ry: 15},
    pescoco: {kind: 'rect', x: 54, y: 33, w: 12, h: 9},
    ombro_d: {kind: 'ellipse', cx: 38, cy: 50, rx: 9, ry: 7},
    ombro_e: {kind: 'ellipse', cx: 82, cy: 50, rx: 9, ry: 7},
    torax: {kind: 'rect', x: 45, y: 45, w: 30, h: 30},
    abdome: {kind: 'rect', x: 46, y: 76, w: 28, h: 28},
    braco_d: {kind: 'rect', x: 27, y: 57, w: 10, h: 32},
    braco_e: {kind: 'rect', x: 83, y: 57, w: 10, h: 32},
    antebraco_d: {kind: 'rect', x: 23, y: 90, w: 10, h: 32},
    antebraco_e: {kind: 'rect', x: 87, y: 90, w: 10, h: 32},
    mao_d: {kind: 'ellipse', cx: 27, cy: 131, rx: 6, ry: 8},
    mao_e: {kind: 'ellipse', cx: 93, cy: 131, rx: 6, ry: 8},
    quadril_d: {kind: 'rect', x: 45, y: 105, w: 14, h: 16},
    quadril_e: {kind: 'rect', x: 61, y: 105, w: 14, h: 16},
    coxa_d: {kind: 'rect', x: 45, y: 122, w: 14, h: 40},
    coxa_e: {kind: 'rect', x: 61, y: 122, w: 14, h: 40},
    joelho_d: {kind: 'ellipse', cx: 52, cy: 169, rx: 7, ry: 6},
    joelho_e: {kind: 'ellipse', cx: 68, cy: 169, rx: 7, ry: 6},
    perna_d: {kind: 'rect', x: 46, y: 176, w: 12, h: 42},
    perna_e: {kind: 'rect', x: 62, y: 176, w: 12, h: 42},
    pe_d: {kind: 'ellipse', cx: 52, cy: 228, rx: 7, ry: 8},
    pe_e: {kind: 'ellipse', cx: 68, cy: 228, rx: 7, ry: 8},
    cervical: {kind: 'rect', x: 54, y: 28, w: 12, h: 14},
    escapula_e: {kind: 'rect', x: 40, y: 46, w: 14, h: 22},
    escapula_d: {kind: 'rect', x: 66, y: 46, w: 14, h: 22},
    toracica: {kind: 'rect', x: 55, y: 45, w: 10, h: 32},
    lombar: {kind: 'rect', x: 48, y: 79, w: 24, h: 22},
    gluteo_e: {kind: 'rect', x: 44, y: 103, w: 15, h: 19},
    gluteo_d: {kind: 'rect', x: 61, y: 103, w: 15, h: 19},
    posterior_coxa_e: {kind: 'rect', x: 45, y: 124, w: 14, h: 42},
    posterior_coxa_d: {kind: 'rect', x: 61, y: 124, w: 14, h: 42},
    panturrilha_e: {kind: 'rect', x: 46, y: 176, w: 12, h: 40},
    panturrilha_d: {kind: 'rect', x: 62, y: 176, w: 12, h: 40},
};

const mapLayout = css({display: 'flex', flexWrap: 'wrap', gap: '6', alignItems: 'flex-start'});
const mapFigure = css({display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1'});
const mapCaption = css({fontSize: 'xs', color: 'text.secondary'});
const mapSvg = css({w: '[150px]', h: 'auto'});
const regionShape = css({
    fill: 'bg.surface',
    stroke: 'border',
    strokeWidth: '1',
    cursor: 'pointer',
    outline: 'none',
    _hover: {fill: 'primary.surface'},
    _focusVisible: {stroke: 'primary', strokeWidth: '2'},
});
const decorative = css({fill: 'bg.surface', stroke: 'border', strokeWidth: '1'});
const regionReadOnly = css({cursor: 'default', _hover: {fill: 'bg.surface'}});
const mapDetails = css({flex: '1', minW: '[220px]', display: 'flex', flexDirection: 'column', gap: '2'});

const painLow = css({fill: 'warning.surface', _hover: {fill: 'warning.surface'}});
const painModerate = css({fill: 'warning', _hover: {fill: 'warning'}});
const painSevere = css({fill: 'danger', _hover: {fill: 'danger'}});

/** Cor da região pela intensidade (EVA 0–10). */
function intensityClass(intensity: number): string {
    if (intensity >= 7) return painSevere;

    if (intensity >= 4) return painModerate;

    return painLow;
}

function ShapeElement({shape, ...props}: {shape: Shape} & SVGProps<SVGRectElement & SVGEllipseElement>) {
    if (shape.kind === 'rect') {
        return <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={3} {...props} />;
    }

    return <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...props} />;
}

interface BodyFigureProps {
    title: string;
    regions: BodyRegion[];
    rows: BodyMapRow[];
    onToggle?: (region: BodyRegion) => void;
}

function BodyFigure({title, regions, rows, onToggle}: BodyFigureProps) {
    return (
        <figure className={mapFigure}>
            <svg viewBox="0 0 120 250" className={mapSvg} role="group" aria-label={`Mapa corporal: ${title}`}>
                {!regions.some((region) => region.id === 'cabeca') && (
                    // Cabeça só de contorno na vista sem região de cabeça (costas).
                    <ellipse cx={60} cy={13} rx={11} ry={13} className={decorative} aria-hidden="true" />
                )}
                {regions.map((region) => {
                    const shape = REGION_SHAPES[region.id];

                    if (!shape) return null;

                    const marked = rows.find((row) => row.region === region.id);
                    const label = marked ? `${region.label}, dor ${marked.intensity} de 10` : region.label;
                    const toggle = onToggle ? () => onToggle(region) : undefined;

                    return (
                        <ShapeElement
                            key={region.id}
                            shape={shape}
                            className={cx(
                                regionShape,
                                !onToggle && regionReadOnly,
                                marked && intensityClass(marked.intensity)
                            )}
                            role={onToggle ? 'button' : 'img'}
                            aria-label={label}
                            aria-pressed={onToggle ? marked !== undefined : undefined}
                            tabIndex={onToggle ? 0 : -1}
                            onClick={toggle}
                            onKeyDown={(event: KeyboardEvent) => {
                                if (toggle && (event.key === 'Enter' || event.key === ' ')) {
                                    event.preventDefault();
                                    toggle();
                                }
                            }}
                        >
                            <title>{label}</title>
                        </ShapeElement>
                    );
                })}
            </svg>
            <figcaption className={mapCaption}>{title}</figcaption>
        </figure>
    );
}

function regionLabel(presets: PhysiotherapyPresets | undefined, region: string): string {
    return presets?.bodyRegions.find((r) => r.id === region)?.label ?? region;
}

function painTypeLabel(presets: PhysiotherapyPresets | undefined, painType: string | null | undefined): string | null {
    if (!painType) return null;

    return presets?.painTypes.find((p) => p.id === painType)?.label ?? painType;
}

function BodyMapInput({field, answer, onChange, presets, readOnly}: StructuredInputProps & {readOnly?: boolean}) {
    const rows = rowsOf(bodyMapRowSchema, answer);
    const regions = presets?.bodyRegions ?? [];
    const emit = (next: BodyMapRow[]) => onChange({fieldId: field.id, valueJson: next});
    const toggle = readOnly
        ? undefined
        : (region: BodyRegion) =>
              emit(
                  rows.some((row) => row.region === region.id)
                      ? rows.filter((row) => row.region !== region.id)
                      : [...rows, {region: region.id, intensity: 5, painType: null}]
              );
    const update = (region: string, patch: Partial<BodyMapRow>) =>
        emit(rows.map((row) => (row.region === region ? {...row, ...patch} : row)));

    return (
        <div className={mapLayout}>
            <BodyFigure
                title="Frente"
                regions={regions.filter((r) => r.view === 'front')}
                rows={rows}
                onToggle={toggle}
            />
            <BodyFigure
                title="Costas"
                regions={regions.filter((r) => r.view === 'back')}
                rows={rows}
                onToggle={toggle}
            />
            <div className={mapDetails} aria-label="Regiões marcadas">
                {rows.length === 0 && (
                    <span className={empty}>{readOnly ? 'Nenhuma região marcada.' : 'Toque nas regiões com dor.'}</span>
                )}
                {rows.map((row) => {
                    const label = regionLabel(presets, row.region);

                    if (readOnly) {
                        const type = painTypeLabel(presets, row.painType);

                        return (
                            <span key={row.region} className={rowText}>
                                {label}: <span className={mono}>{row.intensity}/10</span>
                                {type && <span className={rowMeta}> — {type}</span>}
                            </span>
                        );
                    }

                    return (
                        <div key={row.region} className={rowLine}>
                            <span className={rowText}>{label}</span>
                            <Input
                                aria-label={`Intensidade em ${label}`}
                                type="number"
                                min={0}
                                max={10}
                                className={cx(mono, smallInput)}
                                value={row.intensity}
                                onChange={(e) =>
                                    update(row.region, {
                                        intensity: Math.max(0, Math.min(10, Math.round(Number(e.target.value)))),
                                    })
                                }
                            />
                            <NativeSelect
                                aria-label={`Tipo de dor em ${label}`}
                                value={row.painType ?? ''}
                                onChange={(e) => update(row.region, {painType: e.target.value || null})}
                            >
                                <option value="">Tipo de dor…</option>
                                {presets?.painTypes.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.label}
                                    </option>
                                ))}
                            </NativeSelect>
                            <RemoveButton
                                label={`Desmarcar ${label}`}
                                onClick={() => emit(rows.filter((r) => r.region !== row.region))}
                            />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// ── Leitura ────────────────────────────────────────────────────────────────────

function GoniometryReadOnly({answer, presets}: StructuredInputProps): ReactNode {
    const rows = rowsOf(goniometryRowSchema, answer);

    return rows.length === 0 ? null : (
        <div className={stack}>
            {rows.map((row, index) => (
                <GoniometryRowText key={`${row.joint}-${row.movement}-${index}`} row={row} presets={presets} />
            ))}
        </div>
    );
}

function MuscleStrengthReadOnly({answer, presets}: StructuredInputProps): ReactNode {
    const rows = rowsOf(strengthRowSchema, answer);

    return rows.length === 0 ? null : (
        <div className={stack}>
            {rows.map((row, index) => (
                <span key={`${row.group}-${index}`} className={rowText}>
                    {groupLabel(presets, row.group)} {sideLabel(row.side)}:{' '}
                    <span className={cx(mono, row.grade < 5 && deficit)}>{row.grade}/5</span>
                </span>
            ))}
        </div>
    );
}

function SpecialTestsReadOnly({answer}: StructuredInputProps): ReactNode {
    const rows = rowsOf(specialTestRowSchema, answer);

    return rows.length === 0 ? null : (
        <div className={stack}>
            {rows.map((row, index) => (
                <span key={`${row.test}-${index}`} className={rowText}>
                    {row.test} {sideLabel(row.side)}:{' '}
                    <span className={cx(row.result === 'POSITIVE' && positive)}>{resultLabel(row.result)}</span>
                </span>
            ))}
        </div>
    );
}

function BodyMapReadOnly(props: StructuredInputProps): ReactNode {
    return <BodyMapInput {...props} readOnly />;
}

const EDITORS: Readonly<Record<StructuredFieldType, (props: StructuredInputProps) => ReactNode>> = {
    goniometry: GoniometryInput,
    muscle_strength: MuscleStrengthInput,
    special_tests: SpecialTestsInput,
    body_map: BodyMapInput,
};

const READERS: Readonly<Record<StructuredFieldType, (props: StructuredInputProps) => ReactNode>> = {
    goniometry: GoniometryReadOnly,
    muscle_strength: MuscleStrengthReadOnly,
    special_tests: SpecialTestsReadOnly,
    body_map: BodyMapReadOnly,
};

// ── Entrada pública ────────────────────────────────────────────────────────────

interface StructuredInputProps {
    field: FormFieldDefinition;
    answer: FormAnswer | undefined;
    onChange: (answer: FormAnswer) => void;
    presets: PhysiotherapyPresets | undefined;
}

export interface StructuredFieldProps {
    type: StructuredFieldType;
    field: FormFieldDefinition;
    answer: FormAnswer | undefined;
    onChange?: (answer: FormAnswer) => void;
    readOnly?: boolean;
}

/** Campo estruturado da fisioterapia, em edição ou leitura. */
export function StructuredField({type, field, answer, onChange, readOnly = false}: StructuredFieldProps): ReactNode {
    const presetsQuery = useGetPhysiotherapyPresets({query: {staleTime: Number.POSITIVE_INFINITY}});
    const presets = presetsQuery.data;
    const props: StructuredInputProps = {field, answer, onChange: (a) => onChange?.(a), presets};

    if (readOnly) {
        const content = READERS[type](props);

        return content ?? <p className={empty}>Não respondido</p>;
    }

    const Editor = EDITORS[type];

    return <Editor {...props} />;
}
