import {useId, useState} from 'react';
import {
    AxiosError,
    getListRecordAccessGrantsQueryKey,
    useGetCurrentClinicMember,
    useListClinicMemberDirectory,
    useListRecordAccessGrants,
    useShareRecordAccess,
    type ApiProblem,
    type Record as MedicalRecord,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {Lock} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Button} from '@/components/ui/componentes/button';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {NativeSelect} from '@/components/ui/componentes/native-select';
import {translateApiError} from '@/utils/translate-api-error';
import {SectionCard} from './styles';
import styles from './record-lifecycle.module.css';

/**
 * Registro sigiloso (F22): o autor vê quem pode lê-lo e libera ou retira a leitura de um colega.
 * Só aparece para o autor; para os demais o servidor nem devolve o registro.
 */
export function RecordSharingSection({record}: {record: MedicalRecord}) {
    const me = useGetCurrentClinicMember();
    const isAuthor = me.data?.id === record.createdByMemberId;

    if (record.confidentiality !== 'AUTHOR_ONLY' || !isAuthor) return null;

    return <RecordSharingPanel record={record} />;
}

function RecordSharingPanel({record}: {record: MedicalRecord}) {
    const {t, i18n} = useTranslation();
    const headingId = useId();
    const memberFieldId = useId();
    const reasonFieldId = useId();
    const client = useQueryClient();
    const grants = useListRecordAccessGrants(record.id);
    const directory = useListClinicMemberDirectory();
    const share = useShareRecordAccess();
    const [memberId, setMemberId] = useState('');
    const [reason, setReason] = useState('');
    const dateFormat = new Intl.DateTimeFormat(i18n.resolvedLanguage, {dateStyle: 'short'});

    const names = new Map((directory.data ?? []).map((member) => [member.id, member.displayName]));
    const active = (grants.data ?? []).filter((grant) => grant.canView);
    const activeIds = new Set(active.map((grant) => grant.memberId));
    const candidates = (directory.data ?? []).filter(
        (member) => member.id !== record.createdByMemberId && !activeIds.has(member.id)
    );

    function save(targetMemberId: string, canView: boolean) {
        share.mutate(
            {id: record.id, data: {memberId: targetMemberId, canView, reason: canView ? reason || null : null}},
            {
                onSuccess: () => {
                    toast.success(t(canView ? 'recordSharing.granted' : 'recordSharing.revoked'));
                    setMemberId('');
                    setReason('');
                    void client.invalidateQueries({queryKey: getListRecordAccessGrantsQueryKey(record.id)});
                },
                onError: (error: unknown) => {
                    const detail =
                        error instanceof AxiosError
                            ? (error.response?.data as ApiProblem | undefined)?.detail
                            : undefined;

                    toast.error(translateApiError(detail, t('recordSharing.error')));
                },
            }
        );
    }

    return (
        <SectionCard aria-labelledby={headingId}>
            <div className="head">
                <span className="icon">
                    <Lock aria-hidden="true" />
                </span>
                <div className="right">
                    <h2 id={headingId} className="title">
                        {t('recordSharing.title')}
                    </h2>
                    <div className="sub">{t('recordSharing.intro')}</div>
                </div>
            </div>
            {grants.isError && <p role="alert">{t('recordSharing.loadError')}</p>}
            {grants.isSuccess && active.length === 0 && <p className="empty">{t('recordSharing.empty')}</p>}
            {active.length > 0 && (
                <ul className={styles.history} aria-label={t('recordSharing.title')}>
                    {active.map((grant) => (
                        <li key={grant.id}>
                            <p>
                                <strong>{names.get(grant.memberId) ?? t('recordSharing.unknownMember')}</strong>{' '}
                                {t('recordSharing.since')}{' '}
                                <time dateTime={grant.updatedAt}>{dateFormat.format(new Date(grant.updatedAt))}</time>
                            </p>
                            {grant.reason && <p className={styles.reason}>{grant.reason}</p>}
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={share.isPending}
                                onClick={() => save(grant.memberId, false)}
                            >
                                {t('recordSharing.revoke')}
                            </Button>
                        </li>
                    ))}
                </ul>
            )}
            <form
                className={styles.form}
                onSubmit={(event) => {
                    event.preventDefault();

                    if (memberId) save(memberId, true);
                }}
            >
                <Label htmlFor={memberFieldId}>{t('recordSharing.member')}</Label>
                <NativeSelect id={memberFieldId} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
                    <option value="">{t('recordSharing.choose')}</option>
                    {candidates.map((member) => (
                        <option key={member.id} value={member.id}>
                            {member.displayName ?? member.id}
                        </option>
                    ))}
                </NativeSelect>
                <Label htmlFor={reasonFieldId}>{t('recordSharing.reason')}</Label>
                <Input id={reasonFieldId} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
                <div>
                    <Button type="submit" size="sm" disabled={!memberId || share.isPending}>
                        {t('recordSharing.grant')}
                    </Button>
                </div>
            </form>
        </SectionCard>
    );
}
