import {useState} from 'react';
import {
    getListReceptionTasksQueryKey,
    type ReceptionTask,
    useCancelReceptionTask,
    useCompleteReceptionTask,
    useListReceptionTasks,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {Link} from '@tanstack/react-router';
import {CalendarPlus, Check, ReceiptText, X} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {useCan} from '@/hooks/useCan';
import styles from '@/views/modules/attendance/components/AttendanceQueue/styles.module.css';

function todayKey(): string {
    const now = new Date();

    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/**
 * Pendências da recepção geradas pelo desfecho do atendimento (F05): agendar retorno, cobrar,
 * encaminhar e recados. As tarefas somem quando a ação acontece pelo fluxo normal.
 */
export function ReceptionTasks() {
    const {t, i18n} = useTranslation();
    const queryClient = useQueryClient();
    const canUpdate = useCan({has: 'reception-task:update'});
    const tasks = useListReceptionTasks(
        {status: 'open', limit: 100, dueUntil: null},
        {query: {refetchInterval: 30_000, refetchOnWindowFocus: true}}
    );
    const options = {mutation: {retry: false, onError: () => undefined}};
    const complete = useCompleteReceptionTask(options);
    const cancel = useCancelReceptionTask(options);
    const [pendingId, setPendingId] = useState<string | null>(null);
    const items = tasks.data?.items ?? [];
    const money = new Intl.NumberFormat(i18n.language, {style: 'currency', currency: 'BRL'});
    const dateFormat = new Intl.DateTimeFormat(i18n.language, {day: '2-digit', month: '2-digit', timeZone: 'UTC'});
    const today = todayKey();

    async function resolve(task: ReceptionTask, action: 'done' | 'cancel') {
        setPendingId(task.id);

        try {
            await (action === 'done' ? complete : cancel).mutateAsync({id: task.id});
            toast.success(t(action === 'done' ? 'receptionTasks.doneToast' : 'receptionTasks.cancelledToast'));
        } catch {
            toast.error(t('receptionTasks.actionError'));
        } finally {
            setPendingId(null);
            await queryClient.invalidateQueries({queryKey: getListReceptionTasksQueryKey()});
        }
    }

    function details(task: ReceptionTask): string {
        return [
            task.kind === 'COLLECT_PAYMENT' && task.amountCents !== null && money.format(task.amountCents / 100),
            task.detail,
            task.dueDate && t('receptionTasks.dueOn', {date: dateFormat.format(new Date(`${task.dueDate}T00:00:00Z`))}),
            task.attendedByName && t('attendance.professional', {name: task.attendedByName}),
        ]
            .filter(Boolean)
            .join(' · ');
    }

    return (
        <section className={styles.queue} aria-labelledby="reception-tasks">
            <header className={styles.header}>
                <div>
                    <h2 id="reception-tasks" className={styles.heading}>
                        {t('receptionTasks.title')}
                    </h2>
                    <p className={styles.sub}>{t('receptionTasks.subtitle')}</p>
                </div>
                {tasks.isSuccess && <Badge variant="secondary">{items.length}</Badge>}
            </header>

            {tasks.isPending && <p className={styles.empty}>{t('states.loading')}</p>}
            {tasks.isError && (
                <div className={styles.empty} role="alert">
                    {t('receptionTasks.loadError')}{' '}
                    <Button type="button" variant="outline" size="sm" onClick={() => void tasks.refetch()}>
                        {t('attendance.retry')}
                    </Button>
                </div>
            )}
            {tasks.isSuccess && items.length === 0 && <p className={styles.empty}>{t('receptionTasks.empty')}</p>}
            {tasks.isSuccess && items.length > 0 && (
                <ol className={styles.rows}>
                    {items.map((task) => (
                        <li
                            key={task.id}
                            className={styles.row}
                            aria-label={`${t(`receptionTasks.kind.${task.kind}`)}: ${task.patientName}`}
                        >
                            <div className={styles.identity}>
                                <strong>{task.patientName}</strong>
                                <span className={styles.meta}>{details(task)}</span>
                                {task.note && <span className={styles.meta}>“{task.note}”</span>}
                            </div>
                            <Badge variant={task.dueDate !== null && task.dueDate < today ? 'warning' : 'secondary'}>
                                {t(`receptionTasks.kind.${task.kind}`)}
                            </Badge>
                            <div className={styles.actions}>
                                {task.kind === 'SCHEDULE_RETURN' && task.appointmentId && (
                                    <Button asChild size="sm">
                                        <Link
                                            to="/appointments"
                                            search={{returnFor: task.appointmentId, date: task.dueDate ?? undefined}}
                                        >
                                            <CalendarPlus size={14} aria-hidden />
                                            {t('receptionTasks.bookReturn')}
                                        </Link>
                                    </Button>
                                )}
                                {task.kind === 'COLLECT_PAYMENT' && task.appointmentId && (
                                    <Button asChild size="sm">
                                        <Link to="/appointments" search={{appointmentId: task.appointmentId}}>
                                            <ReceiptText size={14} aria-hidden />
                                            {t('receptionTasks.openPayment')}
                                        </Link>
                                    </Button>
                                )}
                                {canUpdate && (
                                    <>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={pendingId === task.id}
                                            onClick={() => void resolve(task, 'done')}
                                        >
                                            <Check size={14} aria-hidden />
                                            {t('receptionTasks.done')}
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={pendingId === task.id}
                                            aria-label={t('receptionTasks.cancelLabel', {name: task.patientName})}
                                            onClick={() => void resolve(task, 'cancel')}
                                        >
                                            <X size={14} aria-hidden />
                                        </Button>
                                    </>
                                )}
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}
