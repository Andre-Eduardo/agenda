import type {PatientFormScoreSeries} from '@agenda-app/client';
import {CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis} from 'recharts';
import {css} from '@/styled-system/css';
import {token} from '@/styled-system/tokens';
import {flagLabel} from './formDefinition';

const root = css({display: 'flex', flexDirection: 'column', gap: '3'});
const header = css({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: '3',
    flexWrap: 'wrap',
});
const title = css({fontSize: 'sm', fontWeight: 'medium', color: 'text.primary'});
const subtitle = css({fontSize: 'xs', color: 'text.secondary'});
const compare = css({fontSize: 'xs', color: 'text.secondary'});
const mono = css({fontFamily: 'mono', fontVariantNumeric: 'tabular-nums', color: 'text.primary'});
const chartBox = css({h: '56', w: 'full'});
const flagText = css({fontSize: 'xs', color: 'danger'});

function formatDay(iso: string): string {
    return new Date(iso).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: '2-digit'});
}

function signed(value: number): string {
    return value > 0 ? `+${value}` : String(value);
}

/** Linha da pontuação por data, com as faixas de classificação ao fundo (F16). */
export function ScoreChart({series}: {series: PatientFormScoreSeries}) {
    const points = series.points.map((point) => ({
        date: formatDay(point.completedAt),
        score: point.totalScore,
        classification: point.classification,
    }));
    const first = series.points[0];
    const last = series.points.at(-1);
    const ranges = [...series.ranges].sort((a, b) => a.min - b.min);
    const yMin = ranges[0]?.min ?? 0;
    const yMax = ranges.at(-1)?.max ?? Math.max(...points.map((p) => p.score), 1);
    const latestFlags = last?.flags ?? [];

    return (
        <div className={root}>
            <div className={header}>
                <div>
                    <div className={title}>{series.templateName}</div>
                    {series.scoreLabel && <div className={subtitle}>{series.scoreLabel}</div>}
                </div>
                {first && last && (
                    <div className={compare}>
                        1ª aplicação <span className={mono}>{first.totalScore}</span>
                        {first.classification ? ` (${first.classification})` : ''} · última{' '}
                        <span className={mono}>{last.totalScore}</span>
                        {last.classification ? ` (${last.classification})` : ''}
                        {series.points.length > 1 && (
                            <>
                                {' '}
                                · variação <span className={mono}>{signed(last.totalScore - first.totalScore)}</span>
                            </>
                        )}
                    </div>
                )}
            </div>
            {latestFlags.length > 0 && <div className={flagText}>{latestFlags.map(flagLabel).join(' · ')}</div>}
            <div className={chartBox} role="img" aria-label={`Evolução de ${series.templateName}`}>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={points} margin={{top: 8, right: 16, bottom: 0, left: -16}}>
                        {ranges.map((range, index) => (
                            <ReferenceArea
                                key={range.classification}
                                y1={index === 0 ? range.min : range.min - 0.5}
                                y2={index === ranges.length - 1 ? range.max : range.max + 0.5}
                                fill={token.var(index % 2 === 0 ? 'colors.bg.surface' : 'colors.bg.card')}
                                fillOpacity={1}
                                ifOverflow="extendDomain"
                                label={{
                                    value: range.classification,
                                    position: 'insideRight',
                                    fontSize: 10,
                                    fill: token.var('colors.text.tertiary'),
                                }}
                            />
                        ))}
                        <CartesianGrid strokeDasharray="3 3" stroke={token.var('colors.border')} vertical={false} />
                        <XAxis dataKey="date" fontSize={11} stroke={token.var('colors.text.secondary')} />
                        <YAxis
                            domain={[yMin, yMax]}
                            allowDecimals={false}
                            fontSize={11}
                            stroke={token.var('colors.text.secondary')}
                        />
                        <Tooltip
                            formatter={(value) => [String(value), 'Pontuação']}
                            labelFormatter={(label) => {
                                const point = points.find((p) => p.date === String(label));

                                return point?.classification
                                    ? `${String(label)} · ${point.classification}`
                                    : String(label);
                            }}
                        />
                        <Line
                            type="monotone"
                            dataKey="score"
                            stroke={token.var('colors.primary')}
                            strokeWidth={2}
                            dot={{r: 3}}
                            isAnimationActive={false}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
