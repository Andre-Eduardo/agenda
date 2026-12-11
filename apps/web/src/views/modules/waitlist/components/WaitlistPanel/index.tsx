import {useId, useState} from 'react';
import {
    getListWaitlistOpeningsQueryKey,
    getListWaitlistQueryKey,
    getSearchAppointmentsQueryKey,
    SendWaitlistOffersDtoChannel,
    useAcceptWaitlistOffer,
    useDeclineWaitlistOffer,
    useListWaitlist,
    useListWaitlistOpenings,
    useRemoveWaitlistEntry,
    useSendWaitlistOffers,
    type WaitlistCandidate,
    type WaitlistOpening,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {CalendarCheck, Send, Trash2, X} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {Label} from '@/components/ui/componentes/label';
import {NativeSelect} from '@/components/ui/componentes/native-select';
import {useCan} from '@/hooks/useCan';
import {apiErrorMessage} from '@/views/modules/recovery/utils';
import {preferencesSummary} from '../../utils';
import styles from './styles.module.css';

const CHANNELS = Object.values(SendWaitlistOffersDtoChannel);

function isChannel(value: string): value is SendWaitlistOffersDtoChannel {
    return CHANNELS.some((channel) => channel === value);
}

/**
 * Lista de espera na recepção (F09): horários liberados por cancelamento com os pacientes
 * compatíveis, oferta pelo canal escolhido, confirmação de quem aceitou e a fila de espera.
 */
export function WaitlistPanel() {
    const {t, i18n} = useTranslation();
    const channelId = useId();
    const queryClient = useQueryClient();
    const canManage = useCan({has: 'waitlist:manage'});
    const refresh = {refetchInterval: 60_000, refetchOnWindowFocus: true};
    const openings = useListWaitlistOpenings({query: refresh});
    const entries = useListWaitlist({status: 'waiting', patientId: null}, {query: refresh});
    const options = {mutation: {retry: false, onError: () => undefined}};
    const send = useSendWaitlistOffers(options);
    const accept = useAcceptWaitlistOffer(options);
    const decline = useDeclineWaitlistOffer(options);
    const remove = useRemoveWaitlistEntry(options);
    const [channel, setChannel] = useState<SendWaitlistOffersDtoChannel>(SendWaitlistOffersDtoChannel.WHATSAPP);
    const [busy, setBusy] = useState<string | null>(null);
    const slots = openings.data?.data ?? [];
    const waiting = entries.data?.data ?? [];
    const slotFormat = new Intl.DateTimeFormat(i18n.language, {
        weekday: 'short',
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });

    async function run(key: string, action: () => Promise<unknown>, success: string, fallback: string) {
        setBusy(key);

        try {
            await action();
            toast.success(success);
        } catch (error) {
            toast.error(apiErrorMessage(error, fallback));
        } finally {
            setBusy(null);
            await Promise.all([
                queryClient.invalidateQueries({queryKey: getListWaitlistOpeningsQueryKey()}),
                queryClient.invalidateQueries({queryKey: getListWaitlistQueryKey()}),
            ]);
        }
    }

    async function offer(opening: WaitlistOpening, candidate: WaitlistCandidate) {
        const {data} = await send.mutateAsync({
            data: {
                slot: {
                    memberId: opening.memberId,
                    startAt: opening.startAt,
                    endAt: opening.endAt,
                    procedureId: opening.procedureId,
                    sourceAppointmentId: opening.sourceAppointmentId,
                },
                entryIds: [candidate.entryId],
                channel,
            },
        });
        const skipped = data.find((result) => result.skipped !== null)?.skipped;

        if (skipped) throw new Error(t(`waitlist.skipped.${skipped}`));
    }

    function candidateStatus(candidate: WaitlistCandidate): string {
        if (candidate.offer) return t(`waitlist.outcome.${candidate.offer.outcome}`);

        if (candidate.limitReached) return t('waitlist.limitReached');

        return t('waitlist.offersToday', {count: candidate.offersToday});
    }

    return (
        <section className={styles.panel} aria-labelledby="waitlist-panel">
            <header className={styles.header}>
                <div>
                    <h2 id="waitlist-panel" className={styles.heading}>
                        {t('waitlist.title')}
                    </h2>
                    <p className={styles.sub}>{t('waitlist.subtitle')}</p>
                </div>
                {canManage && (
                    <div className={styles.channel}>
                        <Label htmlFor={channelId}>{t('waitlist.channel')}</Label>
                        <NativeSelect
                            id={channelId}
                            value={channel}
                            onChange={(event) => {
                                if (isChannel(event.target.value)) setChannel(event.target.value);
                            }}
                        >
                            {CHANNELS.map((option) => (
                                <option key={option} value={option}>
                                    {t(`waitlist.channels.${option}`)}
                                </option>
                            ))}
                        </NativeSelect>
                    </div>
                )}
            </header>

            <h3 className={styles.subheading}>{t('waitlist.openings')}</h3>
            {openings.isSuccess && slots.length === 0 && <p className={styles.empty}>{t('waitlist.noOpenings')}</p>}
            {slots.map((opening) => (
                <article
                    key={`${opening.memberId}-${opening.startAt}`}
                    className={styles.opening}
                    aria-label={t('waitlist.openingLabel', {when: slotFormat.format(new Date(opening.startAt))})}
                >
                    <p className={styles.slot}>
                        <time dateTime={opening.startAt} className={styles.time}>
                            {slotFormat.format(new Date(opening.startAt))}
                        </time>
                        {opening.memberName && <span className={styles.meta}>{opening.memberName}</span>}
                    </p>
                    <ul className={styles.rows}>
                        {opening.candidates.map((candidate) => {
                            const pending = candidate.offer?.outcome === 'PENDING' ? candidate.offer : null;
                            const key = `${opening.startAt}-${candidate.entryId}`;

                            return (
                                <li key={candidate.entryId} className={styles.row}>
                                    <span className={styles.identity}>
                                        {candidate.patientName}
                                        <span className={styles.meta}>{candidateStatus(candidate)}</span>
                                    </span>
                                    {canManage && (
                                        <span className={styles.actions}>
                                            {pending ? (
                                                <>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        disabled={busy !== null}
                                                        aria-label={t('waitlist.bookFor', {
                                                            patient: candidate.patientName,
                                                        })}
                                                        onClick={() =>
                                                            void run(
                                                                key,
                                                                async () => {
                                                                    await accept.mutateAsync({id: pending.id});
                                                                    await queryClient.invalidateQueries({
                                                                        queryKey: getSearchAppointmentsQueryKey(),
                                                                    });
                                                                },
                                                                t('waitlist.booked'),
                                                                t('waitlist.actionError')
                                                            )
                                                        }
                                                    >
                                                        <CalendarCheck size={14} aria-hidden />
                                                        {t('waitlist.book')}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        disabled={busy !== null}
                                                        onClick={() =>
                                                            void run(
                                                                key,
                                                                () => decline.mutateAsync({id: pending.id}),
                                                                t('waitlist.declined'),
                                                                t('waitlist.actionError')
                                                            )
                                                        }
                                                    >
                                                        <X size={14} aria-hidden />
                                                        {t('waitlist.decline')}
                                                    </Button>
                                                </>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={busy !== null || candidate.limitReached}
                                                    aria-label={t('waitlist.offerTo', {
                                                        patient: candidate.patientName,
                                                    })}
                                                    onClick={() =>
                                                        void run(
                                                            key,
                                                            () => offer(opening, candidate),
                                                            t('waitlist.offerSent'),
                                                            t('waitlist.actionError')
                                                        )
                                                    }
                                                >
                                                    <Send size={14} aria-hidden />
                                                    {t('waitlist.offer')}
                                                </Button>
                                            )}
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </article>
            ))}

            <h3 className={styles.subheading}>
                {t('waitlist.waiting')} {entries.isSuccess && <Badge variant="secondary">{waiting.length}</Badge>}
            </h3>
            {entries.isSuccess && waiting.length === 0 && <p className={styles.empty}>{t('waitlist.noEntries')}</p>}
            <ul className={styles.rows}>
                {waiting.map((entry) => (
                    <li key={entry.id} className={styles.row}>
                        <span className={styles.identity}>
                            {entry.patientName}
                            <span className={styles.meta}>
                                {preferencesSummary(
                                    entry.weekdays,
                                    entry.periods,
                                    i18n.language,
                                    (period) => t(`waitlist.period.${period}`),
                                    t('waitlist.any')
                                )}
                                {entry.status === 'OFFERED' && ` · ${t('waitlist.status.OFFERED')}`}
                                {entry.note && ` · ${entry.note}`}
                            </span>
                        </span>
                        {canManage && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={busy !== null}
                                aria-label={t('waitlist.removeFor', {patient: entry.patientName})}
                                onClick={() =>
                                    void run(
                                        entry.id,
                                        () => remove.mutateAsync({id: entry.id}),
                                        t('waitlist.removed'),
                                        t('waitlist.actionError')
                                    )
                                }
                            >
                                <Trash2 size={14} aria-hidden />
                                {t('waitlist.remove')}
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
