import {useState} from 'react';
import {
    getGetRecoverySummaryQueryKey,
    getListRecoveryQueueQueryKey,
    type RecoveryItem,
    RecoveryQueue,
    useGetRecoverySummary,
    useListRecoveryQueue,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {createFileRoute, Link, useNavigate} from '@tanstack/react-router';
import {CalendarPlus, HeartHandshake, MessageCircle, PhoneCall} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {Button} from '@/components/ui/componentes/button';
import {EmptyStateCard} from '@/components/ui/componentes/empty-state';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {useCan, useCanState} from '@/hooks/useCan';
import {Page} from '@/views/components/Page';
import {RecordContactDialog, SendMessageDialog} from '../../components/RecoveryDialogs';
import {QUEUES, SUMMARY_KEY, isRecoveryQueue} from '../../utils';
import styles from './styles.module.css';

type RecoverySearch = {queue?: RecoveryQueue};

export const Route = createFileRoute('/_stackedLayout/recovery')({
    validateSearch: (search: Record<string, unknown>): RecoverySearch => ({
        queue: isRecoveryQueue(search.queue) ? search.queue : undefined,
    }),
    component: RecoveryPage,
});

type Dialog = {kind: 'message' | 'contact'; item: RecoveryItem} | null;

/**
 * Filas de recuperação (F10): faltas sem remarcação, retornos vencidos e consultas próximas sem
 * confirmação. Cada item tem mensagem pronta, atalho para agendar e registro do contato.
 */
export function RecoveryPage() {
    const {t, i18n} = useTranslation();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const search = Route.useSearch();
    const queue = search.queue ?? RecoveryQueue.NO_SHOW;
    const access = useCanState({has: 'recovery:view'});
    const canManage = useCan({has: 'recovery:manage'});
    const summary = useGetRecoverySummary({query: {enabled: access.allowed}});
    const list = useListRecoveryQueue({queue, limit: 100}, {query: {enabled: access.allowed}});
    const [dialog, setDialog] = useState<Dialog>(null);
    const money = new Intl.NumberFormat(i18n.language, {style: 'currency', currency: 'BRL'});
    const day = new Intl.DateTimeFormat(i18n.language, {day: '2-digit', month: '2-digit', year: 'numeric'});
    const dayTime = new Intl.DateTimeFormat(i18n.language, {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });

    const refresh = () => {
        setDialog(null);
        void queryClient.invalidateQueries({queryKey: getListRecoveryQueueQueryKey()});
        void queryClient.invalidateQueries({queryKey: getGetRecoverySummaryQueryKey()});
    };

    const reference = (item: RecoveryItem) => {
        const at = new Date(item.referenceAt);

        if (item.queue === RecoveryQueue.UNCONFIRMED)
            return t('recovery.reference.UNCONFIRMED', {at: dayTime.format(at)});

        return t(`recovery.reference.${item.queue}`, {date: day.format(at)});
    };

    if (!access.isLoading && !access.allowed) {
        return (
            <Page title={t('recovery.title')}>
                <EmptyStateCard
                    icon={<HeartHandshake size={24} aria-hidden />}
                    title={t('recovery.accessDenied')}
                    description={t('recovery.accessDeniedDescription')}
                />
            </Page>
        );
    }

    return (
        <Page title={t('recovery.title')} subtitle={t('recovery.subtitle')}>
            <div className={styles.root}>
                <div role="tablist" aria-label={t('recovery.queues')} className={styles.tabs}>
                    {QUEUES.map((option) => (
                        <button
                            key={option}
                            type="button"
                            role="tab"
                            aria-selected={option === queue}
                            className={styles.tab}
                            onClick={() => void navigate({to: '/recovery', search: {queue: option}, replace: true})}
                        >
                            {t(`recovery.queueNames.${option}`)}
                            <span className={styles.count}>{summary.data?.[SUMMARY_KEY[option]].count ?? '…'}</span>
                        </button>
                    ))}
                </div>

                <section role="tabpanel" aria-label={t(`recovery.queueNames.${queue}`)} className={styles.root}>
                    <p className={styles.summary}>{t(`recovery.queueHints.${queue}`)}</p>
                    {list.data && list.data.total > 0 && (
                        <p className={styles.summary}>
                            {t('recovery.potential', {
                                count: list.data.total,
                                value: money.format(list.data.potentialBrl),
                            })}
                        </p>
                    )}

                    {(list.isPending || access.isLoading) && <Skeleton className="h-24" />}
                    {list.isError && <p role="alert">{t('recovery.loadError')}</p>}
                    {list.data?.items.length === 0 && (
                        <EmptyStateCard
                            icon={<HeartHandshake size={24} aria-hidden />}
                            title={t('recovery.empty')}
                            description={t(`recovery.emptyHints.${queue}`)}
                        />
                    )}

                    {list.data && list.data.items.length > 0 && (
                        <ul className={styles.list}>
                            {list.data.items.map((item) => (
                                <li
                                    key={`${item.patientId}-${item.appointmentId ?? ''}`}
                                    className={styles.item}
                                    aria-label={item.patientName}
                                >
                                    <div className={styles.info}>
                                        <span className={styles.name}>{item.patientName}</span>
                                        <span className={styles.meta}>
                                            {reference(item)}
                                            {item.procedureName && ` · ${item.procedureName}`}
                                            {item.valueBrl !== null && (
                                                <>
                                                    {' · '}
                                                    <span className={styles.value}>{money.format(item.valueBrl)}</span>
                                                </>
                                            )}
                                        </span>
                                        {item.patientPhone && <span className={styles.meta}>{item.patientPhone}</span>}
                                    </div>
                                    {canManage && (
                                        <div className={styles.actions}>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setDialog({kind: 'message', item})}
                                            >
                                                <MessageCircle size={14} aria-hidden />
                                                {t('recovery.sendMessage')}
                                            </Button>
                                            {item.appointmentId && (
                                                <Button size="sm" variant="outline" asChild>
                                                    {item.queue === RecoveryQueue.UNCONFIRMED ? (
                                                        <Link
                                                            to="/appointments"
                                                            search={{appointmentId: item.appointmentId}}
                                                        >
                                                            <CalendarPlus size={14} aria-hidden />
                                                            {t('recovery.openAppointment')}
                                                        </Link>
                                                    ) : (
                                                        <Link
                                                            to="/appointments"
                                                            search={{returnFor: item.appointmentId, back: 'recovery'}}
                                                        >
                                                            <CalendarPlus size={14} aria-hidden />
                                                            {t('recovery.schedule')}
                                                        </Link>
                                                    )}
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => setDialog({kind: 'contact', item})}
                                            >
                                                <PhoneCall size={14} aria-hidden />
                                                {t('recovery.recordContact')}
                                            </Button>
                                        </div>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            {dialog?.kind === 'message' && (
                <SendMessageDialog item={dialog.item} onClose={() => setDialog(null)} onDone={refresh} />
            )}
            {dialog?.kind === 'contact' && (
                <RecordContactDialog item={dialog.item} onClose={() => setDialog(null)} onDone={refresh} />
            )}
        </Page>
    );
}
