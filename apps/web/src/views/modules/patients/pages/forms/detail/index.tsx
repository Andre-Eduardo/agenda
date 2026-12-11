import {useState} from 'react';
import {
    AxiosError,
    getGetByIdQueryKey,
    getGetPatientFormScoresQueryKey,
    getSearchPatientFormsQueryKey,
    useComplete,
    useGetById,
    useGetPatient,
    useListVersions,
    useSaveDraft,
    type ApiProblem,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {createFileRoute, Link, useNavigate} from '@tanstack/react-router';
import {AlertTriangle, CheckCircle2, Save} from 'lucide-react';
import {toast} from 'sonner';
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
import {SectionCard, SectionCardBody} from '@/components/ui/componentes/card';
import {PageHeader} from '@/components/ui/componentes/page-header';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {css} from '@/styled-system/css';
import {
    answersToPayload,
    flagLabel,
    parseAnswers,
    parseComputed,
    parseFormDefinition,
    type FormAnswer,
    type FormAnswers,
} from '@/views/modules/patients/components/forms/formDefinition';
import {FormRenderer} from '@/views/modules/patients/components/forms/FormRenderer';

export const Route = createFileRoute('/_stackedLayout/patients/$patientId/forms/$formId')({
    component: PatientFormPage,
});

const page = css({display: 'flex', flexDirection: 'column', gap: '5', p: '6', maxW: '[900px]', mx: 'auto'});
const result = css({
    display: 'flex',
    alignItems: 'center',
    gap: '3',
    p: '4',
    borderWidth: '1px',
    borderColor: 'primary.border',
    bg: 'primary.surface',
    rounded: 'md',
});
const resultScore = css({
    fontFamily: 'mono',
    fontVariantNumeric: 'tabular-nums',
    fontSize: '2xl',
    color: 'primary.text',
});
const resultLabel = css({fontSize: 'sm', color: 'text.primary'});
const flagBox = css({
    display: 'flex',
    alignItems: 'center',
    gap: '2',
    p: '3',
    borderWidth: '1px',
    borderColor: 'danger',
    bg: 'danger.surface',
    color: 'danger',
    fontSize: 'sm',
    rounded: 'md',
});
const actions = css({display: 'flex', justifyContent: 'flex-end', gap: '2'});
const errorText = css({fontSize: 'sm', color: 'text.secondary'});

function errorDetail(error: unknown): string | null {
    if (!(error instanceof AxiosError)) return null;

    const data: ApiProblem | undefined = error.response?.data;

    return data?.detail ?? null;
}

function PatientFormPage() {
    const {patientId, formId} = Route.useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const patientQuery = useGetPatient(patientId);
    const formQuery = useGetById(patientId, formId);
    const form = formQuery.data;
    const versionsQuery = useListVersions(form?.templateId ?? '', {query: {enabled: !!form?.templateId}});
    const version = versionsQuery.data?.find((v) => v.id === form?.versionId);
    const definition = version ? parseFormDefinition(version.definitionJson) : null;

    const [edited, setEdited] = useState<FormAnswers | null>(null);
    const answers = edited ?? parseAnswers(form?.responseJson);
    const done = form?.status === 'COMPLETED';
    const computed = done ? parseComputed(form?.computedJson) : null;

    const invalidate = async () => {
        await Promise.all([
            queryClient.invalidateQueries({queryKey: getGetByIdQueryKey(patientId, formId)}),
            queryClient.invalidateQueries({queryKey: getSearchPatientFormsQueryKey(patientId)}),
            queryClient.invalidateQueries({queryKey: getGetPatientFormScoresQueryKey(patientId)}),
        ]);
    };

    const saveDraft = useSaveDraft();
    const complete = useComplete();
    const isSaving = saveDraft.isPending || complete.isPending;

    function handleChange(answer: FormAnswer) {
        setEdited((prev) => ({...(prev ?? parseAnswers(form?.responseJson)), [answer.fieldId]: answer}));
    }

    function handleSaveDraft() {
        saveDraft.mutate(
            {patientId, patientFormId: formId, data: {answers: answersToPayload(answers)}},
            {
                onSuccess: () => {
                    toast.success('Rascunho salvo');
                    void invalidate();
                },
                onError: (error) => toast.error(errorDetail(error) ?? 'Não foi possível salvar o rascunho.'),
            }
        );
    }

    function handleComplete() {
        complete.mutate(
            {patientId, patientFormId: formId, data: {answers: answersToPayload(answers)}},
            {
                onSuccess: () => {
                    toast.success('Formulário concluído');
                    setEdited(null);
                    void invalidate();
                },
                onError: (error) =>
                    toast.error(errorDetail(error) ?? 'Verifique os campos obrigatórios e tente novamente.'),
            }
        );
    }

    const title = definition?.name ?? 'Formulário';

    let body = <Skeleton className={css({h: '64'})} />;

    if (!formQuery.isLoading && !versionsQuery.isLoading) {
        body =
            form && definition ? (
                <FormRenderer definition={definition} answers={answers} onChange={handleChange} readOnly={done} />
            ) : (
                <p className={errorText}>Não foi possível carregar este formulário.</p>
            );
    }

    return (
        <div className={page}>
            <PageHeader
                title={title}
                subtitle={patientQuery.data?.name ?? undefined}
                breadcrumb={
                    <Breadcrumb>
                        <BreadcrumbList>
                            <BreadcrumbItem>
                                <BreadcrumbLink asChild>
                                    <Link to="/patients/$patientId" params={{patientId}}>
                                        {patientQuery.data?.name ?? 'Paciente'}
                                    </Link>
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator />
                            <BreadcrumbItem>
                                <BreadcrumbLink asChild>
                                    <Link to="/patients/$patientId/forms" params={{patientId}}>
                                        Formulários
                                    </Link>
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator />
                            <BreadcrumbItem>
                                <BreadcrumbPage>{title}</BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                }
                actions={
                    form && <Badge variant={done ? 'default' : 'secondary'}>{done ? 'Concluído' : 'Rascunho'}</Badge>
                }
            />

            {computed && typeof computed.totalScore === 'number' && (
                <div className={result} aria-label="Resultado">
                    <CheckCircle2 className={css({w: '5', h: '5', color: 'primary'})} />
                    <span className={resultScore}>{computed.totalScore}</span>
                    <span className={resultLabel}>
                        pontos{computed.classification ? ` · ${computed.classification}` : ''}
                    </span>
                </div>
            )}
            {computed?.flags && computed.flags.length > 0 && (
                <div className={flagBox} role="alert">
                    <AlertTriangle className={css({w: '4', h: '4'})} />
                    {computed.flags.map(flagLabel).join(' · ')}
                </div>
            )}

            <SectionCard>
                <SectionCardBody>{body}</SectionCardBody>
            </SectionCard>

            <div className={actions}>
                <Button
                    variant="outline"
                    onClick={() => navigate({to: '/patients/$patientId/forms', params: {patientId}})}
                >
                    Voltar
                </Button>
                {!done && definition && (
                    <>
                        <Button variant="outline" onClick={handleSaveDraft} disabled={isSaving}>
                            <Save className={css({w: '4', h: '4'})} />
                            Salvar rascunho
                        </Button>
                        <Button onClick={handleComplete} disabled={isSaving}>
                            <CheckCircle2 className={css({w: '4', h: '4'})} />
                            Concluir
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
}
