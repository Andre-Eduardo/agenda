import type {ReactNode} from 'react';
import {useGetTodayDashboard, type TodayDashboard} from '@agenda-app/client';
import {Link} from '@tanstack/react-router';
import {
    Activity,
    ArrowUpRight,
    HeartHandshake,
    CalendarCheck,
    ClipboardList,
    FileWarning,
    PhoneCall,
    Wallet,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {useAccount} from '@/hooks/useAccount';
import {type ActionCardKey, addDays, orderActionCards} from './utils';
import styles from './styles.module.css';

function ActionCard({
    testId,
    cardIcon,
    cardTitle,
    cardValue,
    children,
    link,
}: {
    testId: string;
    cardIcon: ReactNode;
    cardTitle: string;
    cardValue: string;
    children?: ReactNode;
    link: ReactNode;
}) {
    return (
        <section className={styles.card} data-testid={testId} aria-label={cardTitle}>
            <div className={styles.head}>
                <span className={styles.icon}>{cardIcon}</span>
                <span className={styles.title}>{cardTitle}</span>
            </div>
            <div className={styles.value}>{cardValue}</div>
            {children}
            {link}
        </section>
    );
}

/**
 * Painel do dia (F11): cards de ação montados por uma única chamada a `GET /dashboard/today`.
 * Cada card só aparece quando o bloco vem na resposta (o servidor já aplica permissão e escopo).
 */
export function TodayActionCards({roles}: {roles: readonly string[]}) {
    const {t, i18n} = useTranslation();
    const {hasClinicModule} = useAccount();
    const query = useGetTodayDashboard({query: {refetchInterval: 60_000}});

    if (query.isPending) {
        return (
            <div className={styles.grid}>
                <Skeleton className={styles.skeleton} />
                <Skeleton className={styles.skeleton} />
                <Skeleton className={styles.skeleton} />
            </div>
        );
    }

    if (!query.data) return null;

    const dashboard = query.data;
    const cards = orderActionCards(dashboard, roles);

    if (cards.length === 0) return null;

    const money = new Intl.NumberFormat(i18n.language, {style: 'currency', currency: 'BRL'});
    const dateFormat = new Intl.DateTimeFormat(i18n.language, {day: '2-digit', month: '2-digit'});
    const hasReception = hasClinicModule('RECEPTION');
    const timeFormat = new Intl.DateTimeFormat(i18n.language, {hour: '2-digit', minute: '2-digit'});
    const dayLink = (label: string) =>
        hasReception ? (
            <Link to="/reception" className={styles.action}>
                {label} <ArrowUpRight size={12} />
            </Link>
        ) : (
            <Link to="/appointments" search={{date: dashboard.date}} className={styles.action}>
                {label} <ArrowUpRight size={12} />
            </Link>
        );

    const render = (key: ActionCardKey, data: TodayDashboard) => {
        switch (key) {
            case 'agenda': {
                const {agenda} = data;

                if (!agenda) return null;

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-agenda"
                        cardIcon={<CalendarCheck size={16} />}
                        cardTitle={t('dashboard.today.agenda.title')}
                        cardValue={String(agenda.total)}
                        link={dayLink(
                            hasReception
                                ? t('dashboard.today.agenda.openQueue')
                                : t('dashboard.today.agenda.openAgenda')
                        )}
                    >
                        <p className={styles.detail}>{t('dashboard.today.agenda.detail', agenda)}</p>
                    </ActionCard>
                );
            }

            case 'evolutions': {
                const {pendingEvolutions} = data;

                if (!pendingEvolutions) return null;

                const [first] = pendingEvolutions.items;

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-evolutions"
                        cardIcon={<FileWarning size={16} />}
                        cardTitle={t('dashboard.today.evolutions.title')}
                        cardValue={String(pendingEvolutions.total)}
                        link={
                            first ? (
                                <Link
                                    to="/patients/$patientId/records/new"
                                    params={{patientId: first.patientId}}
                                    search={{appointmentId: first.appointmentId}}
                                    className={styles.action}
                                >
                                    {t('dashboard.today.evolutions.openOldest')} <ArrowUpRight size={12} />
                                </Link>
                            ) : (
                                <p className={styles.detail}>{t('dashboard.today.evolutions.none')}</p>
                            )
                        }
                    >
                        {pendingEvolutions.items.length > 0 && (
                            <ul className={styles.list}>
                                {pendingEvolutions.items.map((item) => (
                                    <li key={item.appointmentId}>
                                        <Link
                                            to="/patients/$patientId/records/new"
                                            params={{patientId: item.patientId}}
                                            search={{appointmentId: item.appointmentId}}
                                            className={styles.listLink}
                                        >
                                            {t('dashboard.today.evolutions.item', {
                                                patient: item.patientName,
                                                date: dateFormat.format(new Date(item.startAt)),
                                            })}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </ActionCard>
                );
            }

            case 'receptionTasks': {
                const {receptionTasks} = data;

                if (!receptionTasks || !hasReception) return null;

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-reception-tasks"
                        cardIcon={<ClipboardList size={16} />}
                        cardTitle={t('dashboard.today.receptionTasks.title')}
                        cardValue={String(receptionTasks.open)}
                        link={
                            <Link to="/reception" className={styles.action}>
                                {t('dashboard.today.receptionTasks.open')} <ArrowUpRight size={12} />
                            </Link>
                        }
                    />
                );
            }

            case 'recovery': {
                const {recovery} = data;

                if (!recovery) return null;

                const total = recovery.noShow.count + recovery.overdueReturn.count + recovery.unconfirmed.count;

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-recovery"
                        cardIcon={<HeartHandshake size={16} />}
                        cardTitle={t('dashboard.today.recovery.title')}
                        cardValue={String(total)}
                        link={
                            <Link to="/recovery" className={styles.action}>
                                {t('dashboard.today.recovery.open')} <ArrowUpRight size={12} />
                            </Link>
                        }
                    >
                        <p className={styles.detail}>
                            {t('dashboard.today.recovery.detail', {
                                noShow: recovery.noShow.count,
                                overdue: recovery.overdueReturn.count,
                                unconfirmed: recovery.unconfirmed.count,
                            })}
                        </p>
                    </ActionCard>
                );
            }

            case 'confirmations': {
                const {money: block} = data;

                if (!block) return null;

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-confirmations"
                        cardIcon={<PhoneCall size={16} />}
                        cardTitle={t('dashboard.today.confirmations.title')}
                        cardValue={String(block.unconfirmedCount)}
                        link={
                            <Link
                                to="/appointments"
                                search={{from: data.date, to: addDays(data.date, 7)}}
                                className={styles.action}
                            >
                                {t('dashboard.today.confirmations.open')} <ArrowUpRight size={12} />
                            </Link>
                        }
                    >
                        <p className={styles.detail}>
                            {t('dashboard.today.confirmations.detail', {value: money.format(block.unconfirmedBrl)})}
                        </p>
                    </ActionCard>
                );
            }

            case 'money': {
                const {money: block} = data;

                if (!block) return null;

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-money"
                        cardIcon={<Wallet size={16} />}
                        cardTitle={t('dashboard.today.money.title')}
                        cardValue={money.format(block.expectedBrl)}
                        link={
                            <Link
                                to="/reports"
                                search={{report: 'overview', from: data.date, to: data.date}}
                                className={styles.action}
                            >
                                {t('dashboard.today.money.open')} <ArrowUpRight size={12} />
                            </Link>
                        }
                    >
                        <p className={styles.detail}>
                            {t('dashboard.today.money.detail', {
                                received: money.format(block.receivedBrl),
                                pending: money.format(block.pendingBrl),
                            })}
                        </p>
                    </ActionCard>
                );
            }
            case 'activity': {
                const {activity} = data;

                if (!activity) return null;

                const events = [
                    ...activity.arrivals.map((item) => ({
                        id: `arrival-${item.appointmentId}`,
                        at: item.arrivedAt,
                        text: t('dashboard.today.activity.arrival', {patient: item.patientName}),
                    })),
                    ...(activity.payments ?? []).map((item) => ({
                        id: `payment-${item.appointmentId}-${item.paidAt}`,
                        at: item.paidAt,
                        text: t('dashboard.today.activity.payment', {
                            patient: item.patientName,
                            value: money.format(item.amountBrl),
                        }),
                    })),
                ]
                    .toSorted((a, b) => b.at.localeCompare(a.at))
                    .slice(0, 5);

                return (
                    <ActionCard
                        key={key}
                        testId="today-card-activity"
                        cardIcon={<Activity size={16} />}
                        cardTitle={t('dashboard.today.activity.title')}
                        cardValue={String(activity.arrivals.length)}
                        link={dayLink(t('dashboard.today.activity.open'))}
                    >
                        {events.length === 0 ? (
                            <p className={styles.detail}>{t('dashboard.today.activity.none')}</p>
                        ) : (
                            <ul className={styles.list}>
                                {events.map((event) => (
                                    <li key={event.id} className={styles.detail}>
                                        <span className={styles.time}>{timeFormat.format(new Date(event.at))}</span>{' '}
                                        {event.text}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </ActionCard>
                );
            }
        }

        return null;
    };

    return (
        <div className={styles.grid} data-testid="today-action-cards">
            {cards.map((key) => render(key, dashboard))}
        </div>
    );
}
