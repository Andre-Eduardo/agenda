import {useId, useMemo, useState} from 'react';
import {
    HolidaySource,
    getListHolidaysQueryKey,
    useCreateClinicHoliday,
    useDeleteClinicHoliday,
    useListHolidays,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {Plus, Trash2} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Button} from '@/components/ui/componentes/button';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {useCan} from '@/hooks/useCan';
import {getApiErrorDetail} from '@/views/modules/appointments/shared/appointment-helpers';
import {FormCard, PageHeading, formCardP16} from '../../pages/index/styles';
import {addDaysKey, formatDateKey, todayKey} from './utils';
import styles from './styles.module.css';

/** Feriados nacionais (calculados) e da clínica (cadastrados) dos próximos 12 meses (F18). */
export function HolidaysSection() {
    const {t, i18n} = useTranslation();
    const queryClient = useQueryClient();
    const canEdit = useCan({has: 'clinic:update'});
    const range = useMemo(() => {
        const from = todayKey();

        return {from, to: addDaysKey(from, 365)};
    }, []);
    const holidays = useListHolidays(range);
    const create = useCreateClinicHoliday();
    const remove = useDeleteClinicHoliday();
    const [date, setDate] = useState('');
    const [name, setName] = useState('');
    const [blocksAgenda, setBlocksAgenda] = useState(true);
    const dateId = useId();
    const nameId = useId();

    const refresh = () => queryClient.invalidateQueries({queryKey: getListHolidaysQueryKey()});

    const add = () => {
        if (date === '' || name.trim() === '') return;

        create.mutate(
            {data: {date, name: name.trim(), blocksAgenda}},
            {
                onSuccess: () => {
                    toast.success(t('holidays.created'));
                    setDate('');
                    setName('');
                    setBlocksAgenda(true);
                    void refresh();
                },
                onError: (error) => toast.error(getApiErrorDetail(error) ?? t('holidays.saveError')),
            }
        );
    };

    const removeHoliday = (id: string) =>
        remove.mutate(
            {id},
            {
                onSuccess: () => {
                    toast.success(t('holidays.removed'));
                    void refresh();
                },
                onError: (error) => toast.error(getApiErrorDetail(error) ?? t('holidays.saveError')),
            }
        );

    return (
        <section aria-labelledby="holidays-title">
            <PageHeading>
                <h2 className="title" id="holidays-title">
                    {t('holidays.title')}
                </h2>
                <p className="sub">{t('holidays.description')}</p>
            </PageHeading>
            <FormCard className={formCardP16}>
                {canEdit && (
                    <div className={styles.form}>
                        <div className={styles.field}>
                            <Label htmlFor={dateId}>{t('holidays.date')}</Label>
                            <Input
                                id={dateId}
                                type="date"
                                value={date}
                                onChange={(event) => setDate(event.target.value)}
                            />
                        </div>
                        <div className={styles.field}>
                            <Label htmlFor={nameId}>{t('holidays.name')}</Label>
                            <Input
                                id={nameId}
                                maxLength={120}
                                placeholder={t('holidays.namePlaceholder')}
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                            />
                        </div>
                        <label className={styles.toggle}>
                            <input
                                type="checkbox"
                                aria-label={t('holidays.blocksAgenda')}
                                checked={blocksAgenda}
                                onChange={(event) => setBlocksAgenda(event.target.checked)}
                            />
                            {t('holidays.blocksAgenda')}
                        </label>
                        <Button disabled={create.isPending || date === '' || name.trim() === ''} onClick={add}>
                            <Plus />
                            {t('holidays.add')}
                        </Button>
                    </div>
                )}
                {holidays.isPending && <p role="status">{t('holidays.loading')}</p>}
                {holidays.isError && <p role="alert">{t('holidays.loadError')}</p>}
                {holidays.data && (
                    <ul className={styles.list} aria-label={t('holidays.title')}>
                        {holidays.data.map((holiday) => (
                            <li
                                key={`${holiday.source}-${holiday.id ?? holiday.date}-${holiday.name}`}
                                className={styles.item}
                            >
                                <div>
                                    <div className={styles.name}>{holiday.name}</div>
                                    <p className={styles.metadata}>
                                        {formatDateKey(holiday.date, i18n.language)} ·{' '}
                                        {t(`holidays.source.${holiday.source}`)}
                                        {!holiday.blocksAgenda && ` · ${t('holidays.informative')}`}
                                    </p>
                                </div>
                                {canEdit && holiday.source === HolidaySource.CLINIC && holiday.id !== null && (
                                    <Button
                                        aria-label={t('holidays.remove', {name: holiday.name})}
                                        disabled={remove.isPending}
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => holiday.id !== null && removeHoliday(holiday.id)}
                                    >
                                        <Trash2 />
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </FormCard>
        </section>
    );
}
