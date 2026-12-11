import {useId, useState} from 'react';
import {
    useCreateAppointmentSeries,
    useListPackages,
    usePreviewAppointmentSeries,
    type AppointmentSeriesPreview,
    type CreateAppointmentDtoType,
    type PreviewAppointmentSeriesDto,
} from '@agenda-app/client';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {css} from '@/styled-system/css';
import {getApiErrorDetail} from '../../shared/appointment-helpers';
import * as styles from '../../styles';
import {BLOCKING_STATUSES, canCreateSeries, toggleSkipDate, toggleWeekday, weekdayOf} from './series';

export type SeriesBase = {
    patientId: string;
    attendedByMemberId: string;
    type: CreateAppointmentDtoType;
    startDate: string;
    time: string;
    procedureId?: string;
    durationMinutes?: number;
    note: string | null;
    roomId?: string;
};

const WEEKDAY_KEYS = [0, 1, 2, 3, 4, 5, 6] as const;

const weekdayRow = css({display: 'flex', flexWrap: 'wrap', gap: '1'});
const previewList = css({
    display: 'flex',
    flexDirection: 'column',
    gap: '1',
    maxHeight: '15rem',
    overflowY: 'auto',
    borderWidth: '1px',
    borderRadius: 'md',
    p: '2',
});
const previewRow = css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '2',
    fontSize: 'sm',
});
const skippedRow = css({opacity: 0.6, textDecoration: 'line-through'});
const summary = css({fontSize: 'sm', color: 'fg.muted'});
const toggle = css({display: 'flex', alignItems: 'center', gap: '2', fontSize: 'sm'});

/**
 * Opção "Repetir" do novo agendamento (F18): regra da série, prévia com feriados e conflitos e
 * criação de todas as sessões de uma vez.
 */
export function SeriesPanel({base, onCreated}: {base: SeriesBase | null; onCreated: () => void}) {
    const {t, i18n} = useTranslation();
    const countId = useId();
    const packageId = useId();
    const [weekdays, setWeekdays] = useState<number[]>(() => (base ? [weekdayOf(base.startDate)] : [1]));
    const [count, setCount] = useState(10);
    const [skipHolidays, setSkipHolidays] = useState(true);
    const [skipDates, setSkipDates] = useState<string[]>([]);
    const [patientPackageId, setPatientPackageId] = useState('');
    const [preview, setPreview] = useState<AppointmentSeriesPreview | null>(null);
    const previewMutation = usePreviewAppointmentSeries();
    const createMutation = useCreateAppointmentSeries();
    const packages = useListPackages(base?.patientId ?? '', {query: {enabled: !!base?.patientId}});
    const activePackages = (packages.data ?? []).filter((entry) => entry.status === 'ACTIVE');

    const payload = (dates: string[]): PreviewAppointmentSeriesDto | null =>
        base && {
            patientId: base.patientId,
            attendedByMemberId: base.attendedByMemberId,
            type: base.type,
            startDate: base.startDate,
            time: base.time,
            procedureId: base.procedureId,
            durationMinutes: base.durationMinutes,
            note: base.note,
            roomId: base.roomId,
            weekdays,
            count,
            skipHolidays,
            extendOnSkip: true,
            skipDates: dates,
            patientPackageId: patientPackageId || null,
        };

    const runPreview = (dates: string[]) => {
        const data = payload(dates);

        if (!data) return;

        previewMutation.mutate(
            {data},
            {
                onSuccess: setPreview,
                onError: (error) => toast.error(getApiErrorDetail(error) ?? t('series.previewError')),
            }
        );
    };

    const changeRule = (apply: () => void) => {
        apply();
        setPreview(null);
        setSkipDates([]);
    };

    const toggleDate = (date: string) => {
        const next = toggleSkipDate(skipDates, date);

        setSkipDates(next);
        runPreview(next);
    };

    const create = () => {
        const data = payload(skipDates);

        if (!data) return;

        // A prévia já mostrou os feriados e avisos de expediente das sessões mantidas.
        createMutation.mutate(
            {data: {...data, confirmOutsideAvailability: true}},
            {
                onSuccess: (series) => {
                    toast.success(t('series.created', {count: series.totalSessions}));
                    onCreated();
                },
                onError: (error) => toast.error(getApiErrorDetail(error) ?? t('series.createError')),
            }
        );
    };

    const formatDate = (iso: string) =>
        new Intl.DateTimeFormat(i18n.language, {weekday: 'short', day: '2-digit', month: '2-digit'}).format(
            new Date(iso)
        );

    return (
        <section aria-label={t('series.title')} className={styles.formField}>
            <Label>{t('series.weekdays')}</Label>
            <div className={weekdayRow} role="group" aria-label={t('series.weekdays')}>
                {WEEKDAY_KEYS.map((day) => (
                    <Button
                        key={day}
                        type="button"
                        size="sm"
                        variant={weekdays.includes(day) ? 'default' : 'outline'}
                        aria-pressed={weekdays.includes(day)}
                        onClick={() => changeRule(() => setWeekdays(toggleWeekday(weekdays, day)))}
                    >
                        {t(`series.weekday.${day}`)}
                    </Button>
                ))}
            </div>
            <div className={styles.formRow}>
                <div className={styles.formField}>
                    <Label htmlFor={countId}>{t('series.count')}</Label>
                    <Input
                        id={countId}
                        type="number"
                        min={1}
                        max={60}
                        value={count}
                        onChange={(event) => changeRule(() => setCount(Number(event.target.value)))}
                    />
                </div>
                {activePackages.length > 0 && (
                    <div className={styles.formField}>
                        <Label htmlFor={packageId}>{t('series.package')}</Label>
                        <select
                            id={packageId}
                            value={patientPackageId}
                            onChange={(event) => changeRule(() => setPatientPackageId(event.target.value))}
                        >
                            <option value="">{t('series.noPackage')}</option>
                            {activePackages.map((entry) => (
                                <option key={entry.id} value={entry.id}>
                                    {t('series.packageOption', {
                                        name: entry.planNameSnapshot,
                                        count: entry.remainingCredits,
                                    })}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>
            <label className={toggle}>
                <input
                    type="checkbox"
                    aria-label={t('series.skipHolidays')}
                    checked={skipHolidays}
                    onChange={(event) => changeRule(() => setSkipHolidays(event.target.checked))}
                />
                {t('series.skipHolidays')}
            </label>
            <Button
                type="button"
                variant="outline"
                disabled={!base || count < 1 || count > 60 || previewMutation.isPending}
                onClick={() => runPreview(skipDates)}
            >
                {previewMutation.isPending ? t('series.previewing') : t('series.preview')}
            </Button>
            {preview && (
                <>
                    <ul className={previewList} aria-label={t('series.previewTitle')}>
                        {preview.occurrences.map((occurrence) => (
                            <li key={occurrence.date} className={previewRow}>
                                <span className={occurrence.skipped ? skippedRow : undefined}>
                                    {occurrence.index !== null && `${occurrence.index}. `}
                                    {formatDate(occurrence.startAt)}
                                </span>
                                <span className={toggle}>
                                    {occurrence.status !== 'OK' && (
                                        <Badge
                                            variant={
                                                BLOCKING_STATUSES.includes(occurrence.status)
                                                    ? 'destructive'
                                                    : 'secondary'
                                            }
                                        >
                                            {occurrence.holidayName ?? t(`series.status.${occurrence.status}`)}
                                        </Badge>
                                    )}
                                    {(occurrence.status !== 'HOLIDAY' || !skipHolidays) && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => toggleDate(occurrence.date)}
                                        >
                                            {occurrence.skipped ? t('series.include') : t('series.skip')}
                                        </Button>
                                    )}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <p className={summary} role="status">
                        {t('series.summary', {count: preview.totalSessions})}
                        {preview.warningCount > 0 && ` ${t('series.warnings', {count: preview.warningCount})}`}
                        {preview.blockingCount > 0 && ` ${t('series.blocking', {count: preview.blockingCount})}`}
                    </p>
                    {preview.exceedsPackage && (
                        <p role="alert">{t('series.exceedsPackage', {count: preview.packageAvailableCredits ?? 0})}</p>
                    )}
                    <Button
                        type="button"
                        disabled={
                            !canCreateSeries(preview.occurrences) || preview.exceedsPackage || createMutation.isPending
                        }
                        onClick={create}
                    >
                        {createMutation.isPending
                            ? t('states.saving')
                            : t('series.create', {count: preview.totalSessions})}
                    </Button>
                </>
            )}
        </section>
    );
}
