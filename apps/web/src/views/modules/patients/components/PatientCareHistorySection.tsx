import {useMemo, useState} from 'react';
import {
    useGetPatientCareHistory,
    type PatientCareHistoryAppointment,
    type PatientCareHistoryProfessional,
} from '@agenda-app/client';
import {FileText} from 'lucide-react';
import {Badge} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {EmptyState} from '@/components/ui/componentes/empty-state';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {cx} from '@/styled-system/css';
import {STATUS_LABELS, TYPE_LABELS} from '@/views/modules/appointments/shared/appointment-helpers';
import {professionLabel} from '@/views/modules/patients/components/professionLabels';
import {
    footer,
    groupCard,
    groupCardSelected,
    groupMeta,
    groupMissed,
    groupName,
    groupProfession,
    groupsGrid,
    icon12,
    list,
    recordHint,
    row,
    rowDate,
    rowRight,
    rowTime,
    rowWhat,
    rowWho,
    skeletonRow,
    wrap,
} from './PatientCareHistorySection.styles';

const PAGE = 10;

function day(iso: string): string {
    return new Date(iso).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: 'numeric'});
}

function shortDay(iso: string | null): string | null {
    return iso ? new Date(iso).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit', year: '2-digit'}) : null;
}

function weekday(iso: string): string {
    return new Date(iso).toLocaleDateString('pt-BR', {weekday: 'short'}).replace('.', '');
}

function time(iso: string): string {
    return new Date(iso).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
}

function plural(count: number, one: string, many: string): string {
    return `${count} ${count === 1 ? one : many}`;
}

function GroupCard({
    group,
    selected,
    onSelect,
}: {
    group: PatientCareHistoryProfessional;
    selected: boolean;
    onSelect: () => void;
}) {
    const profession = [professionLabel(group.professionKind), group.specialty].filter(Boolean).join(' · ');
    const last = shortDay(group.lastAt);
    const next = shortDay(group.nextAt);

    return (
        <button
            type="button"
            aria-pressed={selected}
            className={cx(groupCard, selected && groupCardSelected)}
            onClick={onSelect}
        >
            <span className={groupName}>{group.name ?? 'Profissional'}</span>
            {profession && <span className={groupProfession}>{profession}</span>}
            <span className={groupMeta}>
                {plural(group.completedCount, 'atendimento', 'atendimentos')}
                {last && ` · último em ${last}`}
            </span>
            {(next !== null || group.missedCount > 0) && (
                <span className={groupMeta}>
                    {next && `Próxima: ${next}`}
                    {next && group.missedCount > 0 && ' · '}
                    {group.missedCount > 0 && (
                        <span className={groupMissed}>{plural(group.missedCount, 'falta', 'faltas')}</span>
                    )}
                </span>
            )}
        </button>
    );
}

function AppointmentRow({appointment}: {appointment: PatientCareHistoryAppointment}) {
    const what = [
        appointment.procedureName ?? TYPE_LABELS[appointment.type],
        appointment.seriesIndex !== null && appointment.seriesTotal !== null
            ? `Sessão ${appointment.seriesIndex} de ${appointment.seriesTotal}`
            : null,
    ].filter(Boolean);

    return (
        <div className={row}>
            <div>
                <div className={rowDate}>{day(appointment.startAt)}</div>
                <div className={rowTime}>
                    {weekday(appointment.startAt)} · {time(appointment.startAt)}
                </div>
            </div>
            <div>
                <div className={rowWho}>{appointment.attendedByName ?? 'Profissional'}</div>
                <div className={rowWhat}>{what.join(' · ')}</div>
            </div>
            <div className={rowRight}>
                {appointment.recordCount !== null && appointment.recordCount > 0 && (
                    <span className={recordHint} title="Evoluções registradas nesta consulta">
                        <FileText className={icon12} />
                        {plural(appointment.recordCount, 'evolução', 'evoluções')}
                    </span>
                )}
                <Badge status={appointment.status}>{STATUS_LABELS[appointment.status]}</Badge>
            </div>
        </div>
    );
}

/**
 * Histórico de atendimentos do paciente: um cartão por profissional (cada acompanhamento) e a lista
 * de consultas, filtrável pelo cartão. Mostra quando, com quem e o quê; o conteúdo clínico fica nas
 * evoluções, que só o autor lê.
 */
export function PatientCareHistorySection({patientId}: {patientId: string}) {
    const query = useGetPatientCareHistory(patientId);
    const [memberId, setMemberId] = useState<string | null>(null);
    const [visible, setVisible] = useState(PAGE);

    const appointments = useMemo(() => {
        const all = query.data?.appointments ?? [];

        return memberId === null ? all : all.filter((appointment) => appointment.attendedByMemberId === memberId);
    }, [query.data, memberId]);

    if (query.isLoading) {
        return (
            <div className={wrap}>
                {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className={skeletonRow} />
                ))}
            </div>
        );
    }

    if (query.isError) return <EmptyState title="Não foi possível carregar o histórico de atendimentos" />;

    const {data} = query;

    if (!data || data.appointments.length === 0) return <EmptyState title="Nenhum atendimento registrado" />;

    return (
        <div className={wrap}>
            {data.professionals.length > 1 && (
                <div className={groupsGrid} role="group" aria-label="Acompanhamentos por profissional">
                    {data.professionals.map((group) => (
                        <GroupCard
                            key={group.memberId}
                            group={group}
                            selected={memberId === group.memberId}
                            onSelect={() => {
                                setMemberId(memberId === group.memberId ? null : group.memberId);
                                setVisible(PAGE);
                            }}
                        />
                    ))}
                </div>
            )}
            <div className={list}>
                {appointments.slice(0, visible).map((appointment) => (
                    <AppointmentRow key={appointment.id} appointment={appointment} />
                ))}
            </div>
            <div className={footer}>
                <span>
                    {memberId === null
                        ? plural(data.totalCount, 'consulta', 'consultas')
                        : `${plural(appointments.length, 'consulta', 'consultas')} com este profissional`}
                </span>
                {appointments.length > visible && (
                    <Button variant="link" size="sm" onClick={() => setVisible(visible + PAGE)}>
                        Ver mais
                    </Button>
                )}
            </div>
        </div>
    );
}
