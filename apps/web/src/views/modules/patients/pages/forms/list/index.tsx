import {useState} from 'react';
import {
    useGetPatient,
    useGetPatientFormScores,
    useSearchFormTemplates,
    useSearchPatientForms,
    type FormTemplate,
    type PatientForm,
} from '@agenda-app/client';
import type {UseQueryResult} from '@tanstack/react-query';
import {createFileRoute, Link} from '@tanstack/react-router';
import {ClipboardList, Plus} from 'lucide-react';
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
import {SectionCard, SectionCardBody, SectionCardHeader, SectionCardTitle} from '@/components/ui/componentes/card';
import {EmptyState} from '@/components/ui/componentes/empty-state';
import {PageHeader} from '@/components/ui/componentes/page-header';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {css} from '@/styled-system/css';
import {ApplyFormDialog} from '@/views/modules/patients/components/forms/ApplyFormDialog';
import {flagLabel, parseComputed} from '@/views/modules/patients/components/forms/formDefinition';
import {MeasurementComparison} from '@/views/modules/patients/components/forms/MeasurementComparison';
import {ScoreChart} from '@/views/modules/patients/components/forms/ScoreChart';

export const Route = createFileRoute('/_stackedLayout/patients/$patientId/forms')({
    component: PatientFormsPage,
});

interface Paginated<T> {
    data: T[];
    totalCount: number;
}

const page = css({display: 'flex', flexDirection: 'column', gap: '5', p: '6', maxW: '[1100px]', mx: 'auto'});
const rows = css({display: 'flex', flexDirection: 'column'});
const row = css({
    display: 'flex',
    alignItems: 'center',
    gap: '3',
    py: '3',
    borderBottomWidth: '1px',
    borderColor: 'border',
    _last: {borderBottomWidth: '0'},
    _hover: {bg: 'bg.surface'},
    px: '2',
});
const rowIcon = css({w: '4', h: '4', color: 'text.secondary', flexShrink: '0'});
const rowBody = css({flex: '1', minW: '0'});
const rowTitle = css({fontSize: 'sm', fontWeight: 'medium', color: 'text.primary'});
const rowMeta = css({fontSize: 'xs', color: 'text.secondary'});
const mono = css({fontFamily: 'mono', fontVariantNumeric: 'tabular-nums'});
const flag = css({fontSize: 'xs', color: 'danger'});
const charts = css({display: 'grid', gridTemplateColumns: {base: '1fr', lg: '1fr 1fr'}, gap: '6'});

function formatDate(value: string | null | undefined): string {
    if (!value) return '—';

    return new Date(value).toLocaleDateString('pt-BR', {day: '2-digit', month: 'short', year: 'numeric'});
}

function PatientFormsPage() {
    const {patientId} = Route.useParams();
    const [applying, setApplying] = useState(false);
    const patientQuery = useGetPatient(patientId);
    const formsQuery = useSearchPatientForms(patientId, {
        limit: 100,
        sort: {appliedAt: 'desc'},
    }) as unknown as UseQueryResult<Paginated<PatientForm>>;
    const templatesQuery = useSearchFormTemplates({limit: 100}) as unknown as UseQueryResult<Paginated<FormTemplate>>;

    const forms = formsQuery.data?.data ?? [];
    const templatesById = new Map((templatesQuery.data?.data ?? []).map((t) => [t.id, t]));
    const scoredTemplateIds = [
        ...new Set(
            forms
                .filter(
                    (f) => f.status === 'COMPLETED' && typeof parseComputed(f.computedJson)?.totalScore === 'number'
                )
                .map((f) => f.templateId)
        ),
    ];

    return (
        <div className={page}>
            <PageHeader
                title="Formulários e escalas"
                subtitle={patientQuery.data?.name ?? undefined}
                breadcrumb={
                    <Breadcrumb>
                        <BreadcrumbList>
                            <BreadcrumbItem>
                                <BreadcrumbLink asChild>
                                    <Link to="/patients">Pacientes</Link>
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator />
                            <BreadcrumbItem>
                                <BreadcrumbLink asChild>
                                    <Link to="/patients/$patientId" params={{patientId}}>
                                        {patientQuery.data?.name ?? 'Paciente'}
                                    </Link>
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator />
                            <BreadcrumbItem>
                                <BreadcrumbPage>Formulários</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                }
                actions={
                    <Button onClick={() => setApplying(true)}>
                        <Plus className={css({w: '4', h: '4'})} />
                        Aplicar formulário
                    </Button>
                }
            />

            {scoredTemplateIds.length > 0 && (
                <SectionCard>
                    <SectionCardHeader>
                        <SectionCardTitle>Evolução das pontuações</SectionCardTitle>
                    </SectionCardHeader>
                    <SectionCardBody>
                        <div className={charts}>
                            {scoredTemplateIds.map((templateId) => (
                                <TemplateScoreChart key={templateId} patientId={patientId} templateId={templateId} />
                            ))}
                        </div>
                    </SectionCardBody>
                </SectionCard>
            )}

            <MeasurementComparison patientId={patientId} />

            <SectionCard>
                <SectionCardHeader>
                    <SectionCardTitle>Aplicações</SectionCardTitle>
                </SectionCardHeader>
                <SectionCardBody>
                    <FormsList
                        isLoading={formsQuery.isLoading}
                        forms={forms}
                        patientId={patientId}
                        templatesById={templatesById}
                        onApply={() => setApplying(true)}
                    />
                </SectionCardBody>
            </SectionCard>

            {applying && <ApplyFormDialog patientId={patientId} onClose={() => setApplying(false)} />}
        </div>
    );
}

interface FormsListProps {
    isLoading: boolean;
    forms: PatientForm[];
    patientId: string;
    templatesById: Map<string, FormTemplate>;
    onApply: () => void;
}

function FormsList({isLoading, forms, patientId, templatesById, onApply}: FormsListProps) {
    if (isLoading) {
        return (
            <div className={rows}>
                {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className={css({h: '12', my: '1'})} />
                ))}
            </div>
        );
    }

    if (forms.length === 0) {
        return (
            <EmptyState
                icon={<ClipboardList />}
                title="Nenhum formulário aplicado"
                description="Aplique uma anamnese ou uma escala como PHQ-9, GAD-7, EVA ou MRC."
                action={<Button onClick={onApply}>Aplicar formulário</Button>}
            />
        );
    }

    return (
        <div className={rows}>
            {forms.map((form) => {
                const computed = parseComputed(form.computedJson);
                const done = form.status === 'COMPLETED';

                return (
                    <Link
                        key={form.id}
                        to="/patients/$patientId/forms/$formId"
                        params={{patientId, formId: form.id}}
                        className={row}
                    >
                        <ClipboardList className={rowIcon} />
                        <div className={rowBody}>
                            <div className={rowTitle}>
                                {templatesById.get(form.templateId)?.name ?? 'Formulário clínico'}
                            </div>
                            <div className={rowMeta}>
                                {done ? 'Concluído em ' : 'Iniciado em '}
                                <span className={mono}>{formatDate(done ? form.completedAt : form.appliedAt)}</span>
                                {done && typeof computed?.totalScore === 'number' && (
                                    <>
                                        {' · '}
                                        <span className={mono}>{computed.totalScore}</span> pontos
                                        {computed.classification ? ` · ${computed.classification}` : ''}
                                    </>
                                )}
                            </div>
                            {computed?.flags && computed.flags.length > 0 && (
                                <div className={flag}>{computed.flags.map(flagLabel).join(' · ')}</div>
                            )}
                        </div>
                        <Badge variant={done ? 'default' : 'secondary'}>{done ? 'Concluído' : 'Rascunho'}</Badge>
                    </Link>
                );
            })}
        </div>
    );
}

function TemplateScoreChart({patientId, templateId}: {patientId: string; templateId: string}) {
    const {data, isLoading} = useGetPatientFormScores(patientId, {templateId});

    if (isLoading) return <Skeleton className={css({h: '56'})} />;

    if (!data || data.points.length === 0) return null;

    return <ScoreChart series={data} />;
}
