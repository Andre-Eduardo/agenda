import {useGetPatientFormMeasurements, type PatientFormMeasurementSeries} from '@agenda-app/client';
import {SectionCard, SectionCardBody, SectionCardHeader, SectionCardTitle} from '@/components/ui/componentes/card';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {css, cx} from '@/styled-system/css';

/**
 * Comparativo da primeira com a última medida de cada série numérica (F20): EVA, graus da
 * goniometria, grau MRC por grupo e maior dor do mapa corporal. A tela não sabe a profissão: só
 * mostra as séries que os formulários do paciente produziram.
 */

const PAIN_FIELDS = new Set(['eva', 'intensidade_dor', 'mapa_dor.max_intensity']);
const COMPARABLE_PREFIXES = ['adm.', 'forca.'];

/** Dor menor é melhora; nas demais séries (graus, força), valor maior é melhora. */
function lowerIsBetter(fieldId: string): boolean {
    return PAIN_FIELDS.has(fieldId);
}

function isComparable(series: PatientFormMeasurementSeries): boolean {
    return PAIN_FIELDS.has(series.fieldId) || COMPARABLE_PREFIXES.some((prefix) => series.fieldId.startsWith(prefix));
}

function unitOf(fieldId: string): string {
    if (fieldId.startsWith('adm.')) return '°';

    if (fieldId.startsWith('forca.')) return '/5';

    return '/10';
}

function formatDate(value: string): string {
    return new Date(value).toLocaleDateString('pt-BR', {day: '2-digit', month: 'short', year: 'numeric'});
}

const mono = css({fontFamily: 'mono', fontVariantNumeric: 'tabular-nums'});
const meta = css({fontSize: 'xs', color: 'text.secondary'});
const better = css({color: 'success'});
const worse = css({color: 'warning'});

/** Ordem: dor primeiro, depois amplitude e força. */
function rank(fieldId: string): number {
    if (PAIN_FIELDS.has(fieldId)) return 0;

    if (fieldId.startsWith('adm.')) return 1;

    return 2;
}

export function MeasurementComparison({patientId}: {patientId: string}) {
    const measurementsQuery = useGetPatientFormMeasurements(patientId, {fieldIds: ''});
    const series = (measurementsQuery.data ?? [])
        .filter(isComparable)
        .filter((s) => s.points.length > 0)
        .toSorted((a, b) => rank(a.fieldId) - rank(b.fieldId) || a.label.localeCompare(b.label, 'pt-BR'));

    if (series.length === 0) return null;

    return (
        <SectionCard>
            <SectionCardHeader>
                <SectionCardTitle>Comparativo: avaliação inicial × última medida</SectionCardTitle>
            </SectionCardHeader>
            <SectionCardBody>
                <Table aria-label="Comparativo de medidas">
                    <TableHeader>
                        <TableRow>
                            <TableHead>Medida</TableHead>
                            <TableHead>Primeira</TableHead>
                            <TableHead>Última</TableHead>
                            <TableHead>Diferença</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {series.map((s) => {
                            const first = s.points[0];
                            const last = s.points[s.points.length - 1];

                            if (!first || !last) return null;

                            const unit = unitOf(s.fieldId);
                            const delta = last.value - first.value;
                            const improved = lowerIsBetter(s.fieldId) ? delta < 0 : delta > 0;
                            const label =
                                s.fieldId === 'eva' || s.fieldId === 'intensidade_dor' ? 'Dor (EVA)' : s.label;

                            return (
                                <TableRow key={s.fieldId}>
                                    <TableCell>{label}</TableCell>
                                    <TableCell>
                                        <span className={mono}>
                                            {first.value}
                                            {unit}
                                        </span>
                                        <div className={meta}>{formatDate(first.completedAt)}</div>
                                    </TableCell>
                                    <TableCell>
                                        <span className={mono}>
                                            {last.value}
                                            {unit}
                                        </span>
                                        <div className={meta}>{formatDate(last.completedAt)}</div>
                                    </TableCell>
                                    <TableCell>
                                        {s.points.length < 2 ? (
                                            <span className={meta}>Uma medida só</span>
                                        ) : (
                                            <span className={cx(mono, delta !== 0 && (improved ? better : worse))}>
                                                {delta > 0 ? '+' : ''}
                                                {delta}
                                                {unit}
                                            </span>
                                        )}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </SectionCardBody>
        </SectionCard>
    );
}
