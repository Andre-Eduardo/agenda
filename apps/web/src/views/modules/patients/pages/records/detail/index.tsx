import type {ReactNode} from 'react';
import {
    useGetProfessional,
    useGetRecord,
    useGetPatient,
    useListAppointmentFollowUps,
    useSearchRecords,
} from '@agenda-app/client';
import type {
    Record as MedicalRecord,
    Patient,
    ProfessionRecordSection,
    RecordSectionField,
    RecordClinicalStatus,
    RecordConductTagsItem,
    SearchRecordsSortEventDate,
    SearchRecordsParams,
} from '@agenda-app/client';
import type {UseQueryResult} from '@tanstack/react-query';
import {createFileRoute, useNavigate, Link} from '@tanstack/react-router';
import {format} from 'date-fns';
import {
    ChevronRight,
    CalendarPlus,
    ChevronLeft,
    Clock,
    UserRound,
    Sparkles,
    Pencil,
    ShieldCheck,
    Paperclip,
    FileText,
    Download,
    Eye,
    Printer,
    Lock,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {AvatarInitials} from '@/components/ui/componentes/avatar';
import {Badge} from '@/components/ui/componentes/badge';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from '@/components/ui/componentes/breadcrumb';
import {Button} from '@/components/ui/componentes/button';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {useCan} from '@/hooks/useCan';
import {
    CONFIDENTIAL_HINT,
    CONFIDENTIAL_LABEL,
    recordKindLabel,
} from '@/views/modules/patients/components/records/recordConfidentiality';
import {RecordAmendmentsSection, RecordLifecycleActions} from './RecordLifecycle';
import {RecordSharingSection} from './RecordSharing';
import {
    FilesList,
    Notes,
    PageShell,
    SectionCard,
    SkeletonRoot,
    SoapStack,
    TagsGrid,
    TraceCard,
    badgeConduct,
    badgeOrigin,
    badgeStatus,
    breadcrumbMb3,
    btnIconSize8,
    chevronNav,
    chevronPatCard,
    draftBadge,
    errorText,
    icon11,
    icon13,
    icon4,
    pageErrorState,
    signedBadge,
    skeletonH120Rounded14,
    skeletonH160Rounded12,
    skeletonH200Rounded12,
    skeletonH4W64,
    soapLetter,
    traceEditedChip,
    traceIdVal,
    traceMutedInline,
    traceValMono,
} from './styles';

export const Route = createFileRoute('/_stackedLayout/patients/$patientId/records/$recordId')({
    component: RecordDetailPage,
});

// ── Types ──────────────────────────────────────────────────────────────────────

interface PaginatedPage<T> {
    totalCount: number;
    data: T[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function asStr(v: unknown): string | null {
    return typeof v === 'string' && v ? v : null;
}

const PT_WEEKDAYS = [
    'domingo',
    'segunda-feira',
    'terça-feira',
    'quarta-feira',
    'quinta-feira',
    'sexta-feira',
    'sábado',
];
const PT_MONTHS = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
];
const PT_MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function formatFullDate(v: unknown): string {
    const s = asStr(v);

    if (!s) return '—';
    const d = new Date(s);

    return `${PT_WEEKDAYS[d.getDay()]}, ${d.getDate()} de ${PT_MONTHS[d.getMonth()]} de ${d.getFullYear()}`;
}

function formatShortDate(v: unknown): string {
    const s = asStr(v);

    if (!s) return '—';
    const d = new Date(s);

    return `${d.getDate()} ${PT_MONTHS_SHORT[d.getMonth()]}`;
}

function formatDateTime(v: unknown): string {
    const s = asStr(v);

    if (!s) return '—';
    const d = new Date(s);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');

    return `${d.getDate()} ${PT_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
}

function formatTime(v: unknown): string {
    const s = asStr(v);

    if (!s) return '—';

    return new Date(s).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
}

function getAge(birthDate: unknown): number | null {
    const s = asStr(birthDate);

    if (!s) return null;
    const birth = new Date(s);
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();

    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;

    return age;
}

function getAvatarColorIndex(id: string): number {
    let h = 0;

    // eslint-disable-next-line no-bitwise -- standard string-hash uint32 pattern
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;

    return h;
}

function attendanceLabel(type: string | null | undefined): string {
    const map: Record<string, string> = {
        FIRST_VISIT: 'Primeira consulta',
        FOLLOW_UP: 'Retorno',
        EVALUATION: 'Avaliação',
        PROCEDURE: 'Procedimento',
        TELEMEDICINE: 'Telemedicina',
        INTERCURRENCE: 'Intercorrência',
    };

    return type ? (map[type] ?? type) : 'Consulta';
}

function clinicalStatusLabel(status: RecordClinicalStatus): string {
    const map: Record<string, string> = {
        STABLE: 'Estável',
        IMPROVING: 'Melhorando',
        WORSENING: 'Piorando',
        UNCHANGED: 'Sem mudança',
        UNDER_OBSERVATION: 'Em observação',
    };

    return status ? (map[status] ?? status) : '—';
}

function conductLabel(tag: RecordConductTagsItem): string {
    const map: Record<string, string> = {
        PRESCRIPTION: 'Prescrição',
        EXAM_REQUESTED: 'Solicitação de exame',
        REFERRAL: 'Encaminhamento',
        GUIDANCE: 'Orientação',
        THERAPY_ADJUSTMENT: 'Ajuste de terapia',
        FOLLOW_UP_SCHEDULED: 'Retorno agendado',
        KINESIOTHERAPY: 'Cinesioterapia',
        MANUAL_THERAPY: 'Terapia manual',
        MYOFASCIAL_RELEASE: 'Liberação miofascial',
        ELECTROTHERAPY: 'Eletroterapia/TENS',
        THERAPEUTIC_ULTRASOUND: 'Ultrassom terapêutico',
        LASER_THERAPY: 'Laserterapia',
        CRYOTHERAPY: 'Crioterapia',
        THERMOTHERAPY: 'Termoterapia',
        TAPING: 'Bandagem',
        CLINICAL_PILATES: 'Pilates clínico',
        PROPRIOCEPTIVE_TRAINING: 'Treino proprioceptivo',
        NEURAL_MOBILIZATION: 'Mobilização neural',
        HOME_EXERCISES: 'Exercícios domiciliares',
    };

    return map[tag] ?? tag;
}

// ── Skeleton ───────────────────────────────────────────────────────────────────

function DetailSkeleton(): ReactNode {
    return (
        <SkeletonRoot>
            <Skeleton className={skeletonH4W64} />
            <Skeleton className={skeletonH120Rounded14} />
            <Skeleton className={skeletonH200Rounded12} />
            <Skeleton className={skeletonH160Rounded12} />
        </SkeletonRoot>
    );
}

// ── SOAP section ───────────────────────────────────────────────────────────────

type SoapKey = 's' | 'o' | 'a' | 'p' | 'd';

const SOAP_DEFS: ProfessionRecordSection[] = [
    {
        field: 'subjective',
        letter: 's',
        title: 'Subjetivo',
        hint: 'Queixas, história e contexto relatado pelo paciente',
        placeholder: '',
    },
    {
        field: 'objective',
        letter: 'o',
        title: 'Objetivo',
        hint: 'Achados de exame, vitais e dados objetivos',
        placeholder: '',
    },
    {
        field: 'assessment',
        letter: 'a',
        title: 'Avaliação',
        hint: 'Diagnósticos, hipóteses e raciocínio clínico',
        placeholder: '',
    },
    {field: 'plan', letter: 'p', title: 'Plano', hint: 'Conduta, prescrições, exames e retorno', placeholder: ''},
];

function toSoapKey(letter: string): SoapKey {
    switch (letter.toLowerCase()) {
        case 'o':
            return 'o';
        case 'a':
            return 'a';
        case 'p':
            return 'p';
        case 'd':
            return 'd';
        default:
            return 's';
    }
}

function SoapSection({record}: {record: MedicalRecord}): ReactNode {
    const {data: professional} = useGetProfessional(record.responsibleProfessionalId, {
        query: {enabled: !!record.responsibleProfessionalId, staleTime: 10 * 60 * 1000},
    });
    const profile = professional?.professionProfile;
    // Rótulos do perfil só quando o registro usa o mesmo template da profissão; senão, SOAP genérico.
    const useProfile = !!profile && (record.templateType == null || profile.recordTemplate === record.templateType);
    const sections = useProfile && profile ? profile.recordSections : SOAP_DEFS;
    const contents: Record<RecordSectionField, string | null> = {
        subjective: asStr(record.subjective),
        objective: asStr(record.objective),
        assessment: asStr(record.assessment),
        plan: asStr(record.plan),
    };

    return (
        <SectionCard>
            <div className="head">
                <div className="title">{useProfile && profile ? profile.recordTitle : 'Evolução clínica (SOAP)'}</div>
                <div className="sub">Registro estruturado do atendimento</div>
            </div>
            <SoapStack>
                {sections.map((def) => {
                    const content = contents[def.field];

                    return (
                        <div key={def.field} className="soap-item">
                            <div className="head">
                                <span className={soapLetter({v: toSoapKey(def.letter)})}>
                                    {def.letter.toUpperCase()}
                                </span>
                                <div>
                                    <div className="meta-title">{def.title}</div>
                                    <div className="meta-desc">{def.hint}</div>
                                </div>
                            </div>
                            {content ? <p className="body">{content}</p> : <p className="body-empty">Não registrado</p>}
                        </div>
                    );
                })}
            </SoapStack>
        </SectionCard>
    );
}

// ── Tags section ───────────────────────────────────────────────────────────────

function TagsSection({record}: {record: MedicalRecord}): ReactNode {
    const hasStatus = record.clinicalStatus != null;
    const hasTags = record.conductTags.length > 0;

    if (!hasStatus && !hasTags) return null;

    return (
        <SectionCard>
            <div className="head">
                <div className="title">Classificações</div>
            </div>
            <TagsGrid>
                {hasStatus && (
                    <>
                        <div className="tag-label">Status clínico</div>
                        <div>
                            <Badge
                                clinicalStatus={record.clinicalStatus as NonNullable<RecordClinicalStatus>}
                                className={badgeStatus}
                            >
                                <span className="tag-dot" />
                                {clinicalStatusLabel(record.clinicalStatus)}
                            </Badge>
                        </div>
                    </>
                )}
                {hasTags && (
                    <>
                        <div className="tag-label">Condutas</div>
                        <div className="tag-list">
                            {record.conductTags.map((t) => (
                                <Badge key={t} variant="outline" className={badgeConduct}>
                                    {conductLabel(t)}
                                </Badge>
                            ))}
                        </div>
                    </>
                )}
            </TagsGrid>
        </SectionCard>
    );
}

// ── Notes section ──────────────────────────────────────────────────────────────

function RecordFollowUps({recordId}: {recordId: string}) {
    const {t, i18n} = useTranslation();
    const canSchedule = useCan({hasAll: ['appointment:create', 'record:view', 'professional:view']});
    const canView = useCan({has: 'appointment:view'});
    const followUps = useListAppointmentFollowUps(recordId, {query: {enabled: canView}});

    if (!canSchedule && !canView) return null;

    const dateTime = new Intl.DateTimeFormat(i18n.language, {dateStyle: 'short', timeStyle: 'short'});

    return (
        <SectionCard>
            <div className="head">
                <h2 className="title">{t('followUp.title')}</h2>
            </div>
            {canView && followUps.isLoading && <p role="status">{t('states.loading')}</p>}
            {canView && followUps.isError && <p role="status">{t('followUp.listError')}</p>}
            {canView && followUps.isSuccess && followUps.data.length === 0 && (
                <p className="mb-3">{t('followUp.empty')}</p>
            )}
            {canView && followUps.isSuccess && followUps.data.length > 0 && (
                <ul className="mb-3 space-y-2">
                    {followUps.data.map((appointment) => {
                        const date = new Date(appointment.startAt);

                        return (
                            <li key={appointment.id}>
                                <Button asChild variant="outline" size="sm">
                                    <Link
                                        to="/calendar"
                                        search={{date: format(date, 'yyyy-MM-dd'), appointmentId: appointment.id}}
                                    >
                                        {t('followUp.open', {date: dateTime.format(date)})}
                                        {' · '}
                                        {t(`reception.status.${appointment.status}`)}
                                    </Link>
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {canSchedule && (
                <Button asChild size="sm">
                    <Link to="/calendar" search={{followUpFromRecordId: recordId}}>
                        <CalendarPlus size={16} aria-hidden />
                        {t('followUp.schedule')}
                    </Link>
                </Button>
            )}
        </SectionCard>
    );
}

function NotesSection({record}: {record: MedicalRecord}): ReactNode {
    const {t} = useTranslation();
    const description = asStr(record.description);
    const freeNotes = asStr(record.freeNotes);

    return (
        <>
            {description && (
                <SectionCard>
                    <div className="head">
                        <div className="title">{t('recordLifecycle.fields.description')}</div>
                    </div>
                    <Notes>{description}</Notes>
                </SectionCard>
            )}
            {freeNotes && (
                <SectionCard>
                    <div className="head">
                        <div className="title">{t('recordLifecycle.fields.freeNotes')}</div>
                    </div>
                    <Notes>{freeNotes}</Notes>
                </SectionCard>
            )}
        </>
    );
}

// ── Files section ──────────────────────────────────────────────────────────────

function FilesSection({record}: {record: MedicalRecord}): ReactNode {
    return (
        <SectionCard>
            <div className="head">
                <div className="title">
                    <Paperclip className={icon4} />
                    Anexos
                </div>
                {record.files.length > 0 && (
                    <div className="sub">
                        {record.files.length} {record.files.length === 1 ? 'arquivo' : 'arquivos'}
                    </div>
                )}
            </div>
            {record.files.length === 0 ? (
                <div className="empty">
                    <Paperclip className={icon4} />
                    Nenhum anexo nessa evolução.
                </div>
            ) : (
                <FilesList>
                    {record.files.map((f) => (
                        <div key={f.id} className="row">
                            <span className="icon">
                                <FileText className={icon4} />
                            </span>
                            <div className="body-wrap">
                                <div className="name">{f.fileName}</div>
                                {f.description && <div className="sub">{f.description}</div>}
                            </div>
                            <div className="actions">
                                <Button variant="ghost" size="icon" className={btnIconSize8} asChild>
                                    <a href={f.url} target="_blank" rel="noreferrer" aria-label="Visualizar">
                                        <Eye className={icon13} />
                                    </a>
                                </Button>
                                <Button variant="ghost" size="icon" className={btnIconSize8} asChild>
                                    <a href={f.url} download={f.fileName} aria-label="Baixar">
                                        <Download className={icon13} />
                                    </a>
                                </Button>
                            </div>
                        </div>
                    ))}
                </FilesList>
            )}
        </SectionCard>
    );
}

// ── Traceability section ───────────────────────────────────────────────────────

function TraceabilitySection({record}: {record: MedicalRecord}): ReactNode {
    const {t} = useTranslation();
    const isAI = record.source === 'IMPORT';
    const signedAt = asStr(record.signedAt);

    return (
        <TraceCard>
            <div className="bar" />
            <div className="head">
                <div className="title">
                    <ShieldCheck className="shield-icon" />
                    Rastreabilidade do registro
                </div>
                <div className="sub">Auditoria, origem e revisão humana</div>
            </div>
            <div className="trace-grid">
                <div className="trace-row">
                    <div className="key">
                        {t(signedAt ? 'recordLifecycle.lastSignature' : 'recordLifecycle.createdAt')}
                    </div>
                    <div className={traceValMono}>{formatDateTime(signedAt ?? record.createdAt)}</div>
                </div>
                <div className="trace-row">
                    <div className="key">Status</div>
                    <div className="val">
                        {record.isLocked ? (
                            <span className={signedBadge}>
                                <span className="status-dot" />
                                {t('recordLifecycle.lockedStatus')}
                            </span>
                        ) : (
                            <span className={draftBadge}>
                                <span className="status-dot" />
                                {t(signedAt ? 'recordLifecycle.reopenedStatus' : 'recordLifecycle.draftStatus')}
                            </span>
                        )}
                    </div>
                </div>
                <div className="trace-row">
                    <div className="key">Origem do conteúdo</div>
                    <div className="val">
                        {isAI ? (
                            <Badge origin="ai" className={badgeOrigin}>
                                <Sparkles className={icon11} />
                                Gerado por IA e aprovado
                            </Badge>
                        ) : (
                            <Badge origin="manual" className={badgeOrigin}>
                                <Pencil className={icon11} />
                                Registro manual
                            </Badge>
                        )}
                    </div>
                </div>
                {isAI && (
                    <div className="trace-row">
                        <div className="key">Revisão humana</div>
                        <div className="val">
                            {record.wasHumanEdited ? (
                                <span className={traceEditedChip}>
                                    <Pencil className={icon11} />
                                    Conteúdo editado pelo profissional
                                </span>
                            ) : (
                                <span className={traceMutedInline}>
                                    Nenhum campo alterado — sugestão da IA aprovada integralmente.
                                </span>
                            )}
                        </div>
                    </div>
                )}
                <div className="trace-row">
                    <div className="key">ID do registro</div>
                    <div className={traceIdVal}>{record.id}</div>
                </div>
            </div>
        </TraceCard>
    );
}

// ── Main view ──────────────────────────────────────────────────────────────────

function RecordDetailView({
    record,
    patient,
    siblings,
}: {
    record: MedicalRecord;
    patient: Patient;
    siblings: MedicalRecord[];
}) {
    const navigate = useNavigate();

    const idx = siblings.findIndex((s) => s.id === record.id);
    const prev = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
    const next = idx > 0 ? siblings[idx - 1] : null;

    const isAI = record.source === 'IMPORT';
    const age = getAge(patient.birthDate);
    const eventDate = asStr(record.eventDate) ?? record.createdAt;
    const typeLabel = recordKindLabel(record.recordKind) ?? attendanceLabel(record.attendanceType);

    function goToRecord(r: MedicalRecord) {
        void navigate({
            to: '/patients/$patientId/records/$recordId',
            params: {patientId: patient.id, recordId: r.id},
        });
    }

    return (
        <PageShell>
            <div className="inner">
                {/* Breadcrumb */}
                <Breadcrumb className={breadcrumbMb3}>
                    <BreadcrumbList>
                        <BreadcrumbItem>
                            <BreadcrumbLink asChild>
                                <Link to="/patients">Pacientes</Link>
                            </BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                            <BreadcrumbLink asChild>
                                <Link to="/patients/$patientId" params={{patientId: patient.id}}>
                                    {patient.name}
                                </Link>
                            </BreadcrumbLink>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                            <BreadcrumbPage>Evolução</BreadcrumbPage>
                        </BreadcrumbItem>
                    </BreadcrumbList>
                </Breadcrumb>

                {/* Header */}
                <header className="header">
                    <div className="left">
                        <div className="eyebrow">Evolução clínica</div>
                        <div className="title-row">
                            <span className="title-type">{typeLabel}</span>
                            <span className="title-dot">·</span>
                            <span className="title-date">{formatFullDate(eventDate)}</span>
                        </div>
                        <div className="meta">
                            <span className="meta-item">
                                <Clock className={icon13} />
                                {formatTime(eventDate)}
                            </span>
                            {(record.authorName ?? record.responsibleProfessionalName) && (
                                <>
                                    <span className="meta-sep" />
                                    <span className="meta-item">
                                        <UserRound className={icon13} />
                                        {record.authorName ?? record.responsibleProfessionalName}
                                        {record.responsibleProfessionalName &&
                                            record.authorName &&
                                            record.responsibleProfessionalName !== record.authorName &&
                                            ` (responsável: ${record.responsibleProfessionalName})`}
                                    </span>
                                </>
                            )}
                            <span className="meta-sep" />
                            {isAI ? (
                                <Badge origin="ai" className={badgeOrigin}>
                                    <Sparkles className={icon11} />
                                    Aprovado a partir de IA
                                </Badge>
                            ) : (
                                <Badge origin="manual" className={badgeOrigin}>
                                    <Pencil className={icon11} />
                                    Registro manual
                                </Badge>
                            )}
                            {record.confidentiality === 'AUTHOR_ONLY' && (
                                <Badge variant="outline" className={badgeOrigin} title={CONFIDENTIAL_HINT}>
                                    <Lock className={icon11} />
                                    {CONFIDENTIAL_LABEL}
                                </Badge>
                            )}
                        </div>
                    </div>

                    <div className="aside">
                        <div
                            className="pat-card"
                            onClick={() => navigate({to: '/patients/$patientId', params: {patientId: patient.id}})}
                        >
                            <AvatarInitials
                                name={patient.name}
                                colorIndex={getAvatarColorIndex(patient.id)}
                                size="sm"
                            />
                            <div className="pat-body">
                                <div className="pat-name">{patient.name}</div>
                                <div className="pat-meta">{age !== null ? `${age} anos` : '—'}</div>
                            </div>
                            <ChevronRight className={chevronPatCard} />
                        </div>
                        <div className="header-actions">
                            <RecordLifecycleActions key={record.id} record={record} />
                            <Button variant="outline" size="sm">
                                <Printer className={icon4} />
                                Imprimir
                            </Button>
                            <Button variant="outline" size="sm">
                                <Download className={icon4} />
                                Exportar PDF
                            </Button>
                        </div>
                    </div>
                </header>

                {/* Body */}
                <div className="body">
                    <SoapSection record={record} />
                    <RecordFollowUps recordId={record.id} />
                    <TagsSection record={record} />
                    <NotesSection record={record} />
                    <FilesSection record={record} />
                    <TraceabilitySection record={record} />
                    <RecordSharingSection record={record} />
                    <RecordAmendmentsSection recordId={record.id} />
                </div>

                {/* Bottom navigation */}
                <nav className="nav">
                    <button type="button" className="nav-btn" disabled={!prev} onClick={() => prev && goToRecord(prev)}>
                        <ChevronLeft className={chevronNav} />
                        <span className="nav-stack">
                            <span className="nav-label">Evolução anterior</span>
                            {prev && (
                                <span className="nav-sub">
                                    {formatShortDate(prev.eventDate ?? prev.createdAt)} ·{' '}
                                    {attendanceLabel(prev.attendanceType)}
                                </span>
                            )}
                        </span>
                    </button>

                    <button
                        type="button"
                        className="nav-center"
                        onClick={() => navigate({to: '/patients/$patientId', params: {patientId: patient.id}})}
                    >
                        Ver todas as evoluções
                    </button>

                    <button
                        type="button"
                        className="nav-btn nav-btn-end"
                        disabled={!next}
                        onClick={() => next && goToRecord(next)}
                    >
                        <span className="nav-stack">
                            <span className="nav-label">Evolução seguinte</span>
                            {next && (
                                <span className="nav-sub">
                                    {formatShortDate(next.eventDate ?? next.createdAt)} ·{' '}
                                    {attendanceLabel(next.attendanceType)}
                                </span>
                            )}
                        </span>
                        <ChevronRight className={chevronNav} />
                    </button>
                </nav>
            </div>
        </PageShell>
    );
}

// ── Entry ──────────────────────────────────────────────────────────────────────

export function RecordDetailPage() {
    const {patientId, recordId} = Route.useParams();
    const navigate = useNavigate();

    const {data: record, isLoading: loadingRecord, isError: errorRecord} = useGetRecord(recordId);
    const {data: patient, isLoading: loadingPatient, isError: errorPatient} = useGetPatient(patientId);

    // See patients/pages/detail — SearchRecordsParams marks these filters as required
    // strings even though the server treats them as optional; omit rather than send ''.
    const siblingsQuery = useSearchRecords({
        patientId,
        term: '',
        cursor: null,
        limit: 100,
        sort: {eventDate: 'desc' as SearchRecordsSortEventDate},
    } as SearchRecordsParams) as unknown as UseQueryResult<PaginatedPage<MedicalRecord>>;

    if (loadingRecord || loadingPatient) return <DetailSkeleton />;

    if (errorRecord || errorPatient || !record || !patient || record.patientId !== patientId) {
        return (
            <div className={pageErrorState}>
                <p className={errorText}>Evolução não encontrada ou erro ao carregar.</p>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate({to: '/patients/$patientId', params: {patientId}})}
                >
                    Voltar para o paciente
                </Button>
            </div>
        );
    }

    return <RecordDetailView record={record} patient={patient} siblings={siblingsQuery.data?.data ?? []} />;
}
