import {useEffect, useRef, useState} from 'react';
import {
    useGetClinicBillingReport,
    useGetCurrentClinicMember,
    useGetRevenueReport,
    useListClinicMembers,
    RegisterPaymentDtoPaymentMethod,
    RegisterPaymentDtoStatus,
    type GetRevenueReportParams,
} from '@agenda-app/client';
import {createFileRoute} from '@tanstack/react-router';
import {CalendarDays, ChevronLeft, ChevronRight} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {Badge, type badgeVariants} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {SegmentedControl, SegmentedControlItem} from '@/components/ui/componentes/segmented-control';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/componentes/select';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {useAccount} from '@/hooks/useAccount';
import {useCan} from '@/hooks/useCan';
import {formatBRL, formatUSD} from '@/lib/utils';
import {REVENUE_AMOUNT_FIELDS} from '@/utils/appointment-revenue';
import {Page} from '@/views/components/Page';
import {AccountsTab} from '@/views/modules/financial/components/AccountsTab';
import {CardsTab} from '@/views/modules/financial/components/CardsTab';
import {CashFlowTab} from '@/views/modules/financial/components/CashFlowTab';
import {EntriesTab} from '@/views/modules/financial/components/EntriesTab';
import {PayoutsTab} from '@/views/modules/financial/components/PayoutsTab';
import {PlansTab} from '@/views/modules/financial/components/PlansTab';
import {
    dateInputWrap,
    datePickerTrigger,
    dateTextInput,
    emptyText,
    filterBar,
    filterField,
    filterLabel,
    highlightCard,
    highlightRow,
    nativeDateInput,
    paginationActions,
    paginationBar,
    paginationInfo,
    sectionBlock,
    sectionTitleText,
    skeletonBlock,
    statCard,
    statGrid,
    statLabel,
    statSub,
    statValue,
    tabPanel,
} from './styles';

type BadgeVariant = NonNullable<Parameters<typeof badgeVariants>[0]>['variant'];

// ─── Route ───────────────────────────────────────────────────────────────────

export const Route = createFileRoute('/_stackedLayout/financial')({
    component: FinancialPage,
});

// ─── Shared labels ───────────────────────────────────────────────────────────

const PAYMENT_STATUS_BADGE: Record<string, BadgeVariant> = {
    PENDING: 'warning',
    PAID: 'success',
    EXEMPT: 'secondary',
    REFUNDED: 'destructive',
};

const PLAN_LABELS: Record<string, string> = {
    STARTER: 'Starter',
    CONSULTORIO: 'Consultório',
    CLINICA: 'Clínica',
    ESPECIALISTA: 'Especialista',
};

function firstDayOfMonth(): string {
    const d = new Date();

    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function today(): string {
    const date = new Date();

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDateInput(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
}

function parseDateInput(value: string): string | null {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);

    if (!match) return null;

    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    const date = new Date(year, month - 1, day);

    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;

    return `${match[3]}-${match[2]}-${match[1]}`;
}

function LocalizedDateInput({
    value,
    onChange,
    label,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
}) {
    const pickerRef = useRef<HTMLInputElement>(null);
    const [display, setDisplay] = useState(() => formatDateInput(value));

    useEffect(() => setDisplay(formatDateInput(value)), [value]);

    return (
        <div className={dateInputWrap}>
            <Input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={display}
                placeholder="dd/mm/aaaa"
                aria-label={label}
                className={dateTextInput}
                onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '').slice(0, 8);
                    const next = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');

                    setDisplay(next);

                    if (!next) {
                        onChange('');
                    } else {
                        const iso = parseDateInput(next);

                        if (iso) onChange(iso);
                    }
                }}
                onBlur={() => {
                    if (!parseDateInput(display)) setDisplay(formatDateInput(value));
                }}
            />
            <button
                type="button"
                className={datePickerTrigger}
                aria-label={`Selecionar ${label.toLowerCase()}`}
                onClick={() => {
                    if (pickerRef.current?.showPicker) pickerRef.current.showPicker();
                    else pickerRef.current?.click();
                }}
            >
                <CalendarDays size={16} strokeWidth={1.5} />
            </button>
            <input
                ref={pickerRef}
                type="date"
                tabIndex={-1}
                aria-hidden="true"
                className={nativeDateInput}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
        </div>
    );
}

// ─── Page ────────────────────────────────────────────────────────────────────

const FINANCIAL_TABS = [
    'receita',
    'lancamentos',
    'fluxo',
    'contas',
    'cartoes',
    'repasses',
    'custos',
    'planos',
] as const;

type FinancialTab = (typeof FINANCIAL_TABS)[number];

function isFinancialTab(value: string): value is FinancialTab {
    return FINANCIAL_TABS.some((tab) => tab === value);
}

function FinancialPage() {
    const memberQuery = useGetCurrentClinicMember();
    const clinicId = memberQuery.data?.clinicId ?? '';
    const {t} = useTranslation();
    const canViewReports = useCan({has: 'financial-report:view'});
    const canViewEntries = useCan({has: 'financial-entry:view'});
    const canViewAccounts = useCan({has: 'financial-account:view'});
    const canViewPayouts = useCan({has: 'payout:view'});
    // A solo account is a single professional: the page is about their own money.
    const {isSolo} = useAccount();
    const [chosenTab, setChosenTab] = useState<FinancialTab | null>(null);
    // A professional who only sees their payouts lands on that tab.
    const tab: FinancialTab = chosenTab ?? (canViewReports || !canViewPayouts ? 'receita' : 'repasses');

    return (
        <Page
            title={isSolo ? 'Meu financeiro' : 'Financeiro'}
            subtitle={
                isSolo
                    ? 'Seus recebimentos, custos do sistema e planos dos seus pacientes.'
                    : 'Receita da clínica, custo por profissional e planos do paciente.'
            }
        >
            <SegmentedControl value={tab} onValueChange={(value) => isFinancialTab(value) && setChosenTab(value)}>
                {canViewReports && <SegmentedControlItem value="receita">Receita</SegmentedControlItem>}
                {canViewEntries && (
                    <SegmentedControlItem value="lancamentos">{t('finance.tabs.entries')}</SegmentedControlItem>
                )}
                {canViewReports && (
                    <SegmentedControlItem value="fluxo">{t('finance.tabs.cashFlow')}</SegmentedControlItem>
                )}
                {canViewAccounts && (
                    <SegmentedControlItem value="contas">{t('appointmentRevenue.accounts.tab')}</SegmentedControlItem>
                )}
                {canViewAccounts && (
                    <SegmentedControlItem value="cartoes">{t('finance.tabs.cards')}</SegmentedControlItem>
                )}
                {canViewPayouts && !isSolo && (
                    <SegmentedControlItem value="repasses">{t('finance.tabs.payouts')}</SegmentedControlItem>
                )}
                {canViewReports && <SegmentedControlItem value="custos">Custos</SegmentedControlItem>}
                {canViewReports && <SegmentedControlItem value="planos">Planos e Convênios</SegmentedControlItem>}
            </SegmentedControl>

            {tab === 'receita' && canViewReports && <RevenueTab clinicId={clinicId} solo={isSolo} />}
            {tab === 'lancamentos' && canViewEntries && <EntriesTab />}
            {tab === 'fluxo' && canViewReports && <CashFlowTab />}
            {tab === 'contas' && canViewAccounts && <AccountsTab />}
            {tab === 'cartoes' && canViewAccounts && <CardsTab />}
            {tab === 'repasses' && canViewPayouts && <PayoutsTab />}
            {tab === 'custos' && canViewReports && <CostsTab clinicId={clinicId} />}
            {tab === 'planos' && canViewReports && <PlansTab clinicId={clinicId} />}
        </Page>
    );
}

// ─── Receita ─────────────────────────────────────────────────────────────────

function RevenueTab({clinicId, solo}: {clinicId: string; solo: boolean}) {
    const {t} = useTranslation();
    const [startDate, setStartDate] = useState(firstDayOfMonth);
    const [endDate, setEndDate] = useState(today);
    const [professionalMemberId, setProfessionalMemberId] = useState('ALL');
    const [paymentMethod, setPaymentMethod] = useState<RegisterPaymentDtoPaymentMethod | 'ALL'>('ALL');
    const [status, setStatus] = useState<RegisterPaymentDtoStatus | 'ALL'>('ALL');
    const [page, setPage] = useState(1);

    const professionalsQuery = useListClinicMembers({clinicId}, {query: {enabled: !!clinicId && !solo}});
    const professionals = (professionalsQuery.data ?? []).filter((m) => m.roles.includes('PROFESSIONAL'));

    const filters: GetRevenueReportParams = {
        startDate: startDate && new Date(`${startDate}T00:00:00`).toISOString(),
        endDate: endDate && new Date(`${endDate}T23:59:59.999`).toISOString(),
        ...(professionalMemberId !== 'ALL' ? {professionalMemberId} : {}),
        ...(paymentMethod !== 'ALL' ? {paymentMethod} : {}),
        ...(status !== 'ALL' ? {status} : {}),
    };

    const enabled = !!clinicId && !!startDate && !!endDate;
    const reportQuery = useGetRevenueReport(clinicId, {...filters, page, pageSize: 20}, {query: {enabled}});

    const summary = reportQuery.data?.summary;
    const pagination = reportQuery.data?.pagination;
    const payments = reportQuery.data?.payments ?? [];
    const totalPages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.pageSize)) : 1;

    function updateFilter<T>(setter: (v: T) => void) {
        return (value: T) => {
            setter(value);
            setPage(1);
        };
    }

    return (
        <div className={tabPanel}>
            <div className={filterBar}>
                <div className={filterField}>
                    <Label className={filterLabel}>Início</Label>
                    <LocalizedDateInput label="Início" value={startDate} onChange={updateFilter(setStartDate)} />
                </div>
                <div className={filterField}>
                    <Label className={filterLabel}>Fim</Label>
                    <LocalizedDateInput label="Fim" value={endDate} onChange={updateFilter(setEndDate)} />
                </div>
                {!solo && (
                    <div className={filterField}>
                        <Label className={filterLabel}>Profissional</Label>
                        <Select value={professionalMemberId} onValueChange={updateFilter(setProfessionalMemberId)}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ALL">Todos</SelectItem>
                                {professionals.map((p) => (
                                    <SelectItem key={p.id} value={p.id}>
                                        {p.displayName ?? 'Sem nome'}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
                <div className={filterField}>
                    <Label className={filterLabel}>Forma de pagamento</Label>
                    <Select
                        value={paymentMethod}
                        onValueChange={(value: RegisterPaymentDtoPaymentMethod | 'ALL') =>
                            updateFilter(setPaymentMethod)(value)
                        }
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="ALL">Todas</SelectItem>
                            {Object.values(RegisterPaymentDtoPaymentMethod).map((code) => (
                                <SelectItem key={code} value={code}>
                                    {t(`appointmentRevenue.methods.${code}`)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
                <div className={filterField}>
                    <Label className={filterLabel}>Status</Label>
                    <Select
                        value={status}
                        onValueChange={(value: RegisterPaymentDtoStatus | 'ALL') => updateFilter(setStatus)(value)}
                    >
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="ALL">Todos</SelectItem>
                            {Object.values(RegisterPaymentDtoStatus).map((code) => (
                                <SelectItem key={code} value={code}>
                                    {t(`appointmentRevenue.statuses.${code}`)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {reportQuery.isLoading ? (
                <Skeleton className={skeletonBlock} />
            ) : (
                summary && (
                    <div className={statGrid}>
                        <div className={statCard}>
                            <span className={statLabel}>{t('appointmentRevenue.expectedBrl')}</span>
                            <span className={statValue}>{formatBRL(summary.totalBrl)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>{t('appointmentRevenue.receivedBrl')}</span>
                            <span className={statValue}>{formatBRL(summary.totalPaid)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>{t('appointmentRevenue.pendingBrl')}</span>
                            <span className={statValue}>{formatBRL(summary.totalPending)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Isento</span>
                            <span className={statValue}>{formatBRL(summary.totalExempt)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Reembolsado</span>
                            <span className={statValue}>{formatBRL(summary.totalRefunded)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Consultas</span>
                            <span className={statValue}>{summary.appointmentCount}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Ticket médio</span>
                            <span className={statValue}>{formatBRL(summary.avgTicketBrl)}</span>
                        </div>
                    </div>
                )
            )}

            {(reportQuery.data?.byPaymentMethod.length ?? 0) > 0 && (
                <div className={sectionBlock}>
                    <span className={sectionTitleText}>Por forma de pagamento</span>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Método</TableHead>
                                <TableHead>Qtd.</TableHead>
                                <TableHead>Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(reportQuery.data?.byPaymentMethod ?? []).map((row) => (
                                <TableRow key={row.method}>
                                    <TableCell>{t(`appointmentRevenue.methods.${row.method}`)}</TableCell>
                                    <TableCell>{row.count}</TableCell>
                                    <TableCell>{formatBRL(row.totalBrl)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            {!solo && (reportQuery.data?.byProfessional.length ?? 0) > 0 && (
                <div className={sectionBlock}>
                    <span className={sectionTitleText}>Por profissional</span>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Profissional</TableHead>
                                <TableHead>Qtd.</TableHead>
                                <TableHead>Total</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(reportQuery.data?.byProfessional ?? []).map((row) => (
                                <TableRow key={row.memberId}>
                                    <TableCell>{row.displayName}</TableCell>
                                    <TableCell>{row.count}</TableCell>
                                    <TableCell>{formatBRL(row.totalBrl)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            <div className={sectionBlock}>
                <span className={sectionTitleText}>{t('appointmentRevenue.reportTitle')}</span>
                {reportQuery.isLoading && <Skeleton className={skeletonBlock} />}

                {reportQuery.isError && (
                    <p role="alert" className={emptyText}>
                        {t('appointmentRevenue.reportError')}
                    </p>
                )}
                {reportQuery.isSuccess && payments.length === 0 && (
                    <p className={emptyText}>{t('appointmentRevenue.reportEmpty')}</p>
                )}

                {!reportQuery.isLoading && payments.length > 0 && (
                    <>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Paciente</TableHead>
                                    <TableHead>Profissional</TableHead>
                                    <TableHead>{t('appointmentRevenue.appointmentDate')}</TableHead>
                                    <TableHead>{t('procedure.selection')}</TableHead>
                                    <TableHead>{t('appointmentRevenue.method')}</TableHead>
                                    <TableHead>Status</TableHead>
                                    {REVENUE_AMOUNT_FIELDS.map((field) => (
                                        <TableHead key={field}>{t(`appointmentRevenue.${field}`)}</TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {payments.map((payment) => (
                                    <TableRow key={payment.appointmentId}>
                                        <TableCell>{payment.patientName}</TableCell>
                                        <TableCell>{payment.professionalName}</TableCell>
                                        <TableCell>
                                            {new Date(payment.appointmentDate).toLocaleDateString('pt-BR')}
                                        </TableCell>
                                        <TableCell>{payment.procedureName ?? '—'}</TableCell>
                                        <TableCell>
                                            {payment.paymentMethod
                                                ? t(`appointmentRevenue.methods.${payment.paymentMethod}`)
                                                : t('appointmentRevenue.noMethod')}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={PAYMENT_STATUS_BADGE[payment.status] ?? 'outline'}>
                                                {t(`appointmentRevenue.statuses.${payment.status}`)}
                                            </Badge>
                                        </TableCell>
                                        {REVENUE_AMOUNT_FIELDS.map((field) => (
                                            <TableCell key={field}>{formatBRL(payment[field])}</TableCell>
                                        ))}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {pagination && (
                            <div className={paginationBar}>
                                <span className={paginationInfo}>
                                    {t('appointmentRevenue.pagination', {
                                        page: pagination.page,
                                        totalPages,
                                        count: pagination.total,
                                    })}
                                </span>
                                <div className={paginationActions}>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={page <= 1}
                                        onClick={() => setPage((p) => p - 1)}
                                    >
                                        <ChevronLeft size={14} />
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={page >= totalPages}
                                        onClick={() => setPage((p) => p + 1)}
                                    >
                                        <ChevronRight size={14} />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

// ─── Custos ──────────────────────────────────────────────────────────────────

function monthOptions(): number[] {
    return Array.from({length: 12}, (_, i) => i + 1);
}

function CostsTab({clinicId}: {clinicId: string}) {
    const now = new Date();
    const [year, setYear] = useState(now.getFullYear());
    const [month, setMonth] = useState(now.getMonth() + 1);

    const reportQuery = useGetClinicBillingReport(clinicId, {year, month}, {query: {enabled: !!clinicId}});
    const report = reportQuery.data;

    return (
        <div className={tabPanel}>
            <div className={filterBar}>
                <div className={filterField}>
                    <Label className={filterLabel}>Ano</Label>
                    <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} />
                </div>
                <div className={filterField}>
                    <Label className={filterLabel}>Mês</Label>
                    <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {monthOptions().map((m) => (
                                <SelectItem key={m} value={String(m)}>
                                    {String(m).padStart(2, '0')}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {reportQuery.isLoading && <Skeleton className={skeletonBlock} />}

            {!reportQuery.isLoading && !report && <p className={emptyText}>Nenhum dado para o período selecionado.</p>}

            {!reportQuery.isLoading && report && (
                <>
                    <div className={statGrid}>
                        <div className={statCard}>
                            <span className={statLabel}>Receita de planos</span>
                            <span className={statValue}>{formatBRL(report.summary.totalRevenueBrl)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Custo de IA</span>
                            <span className={statValue}>{formatBRL(report.summary.totalAiCostBrl)}</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Margem média</span>
                            <span className={statValue}>{report.summary.avgMarginPercent.toFixed(1)}%</span>
                        </div>
                        <div className={statCard}>
                            <span className={statLabel}>Membros</span>
                            <span className={statValue}>{report.summary.totalMembers}</span>
                        </div>
                    </div>

                    {(report.summary.mostExpensiveMember ?? report.summary.mostActiveByChat) && (
                        <div className={highlightRow}>
                            {report.summary.mostExpensiveMember && (
                                <div className={highlightCard}>
                                    <span className={statLabel}>Membro mais caro (IA)</span>
                                    <span className={sectionTitleText}>
                                        {report.summary.mostExpensiveMember.displayName}
                                    </span>
                                    <span className={statSub}>
                                        {formatUSD(report.summary.mostExpensiveMember.aiCostUsd)}
                                    </span>
                                </div>
                            )}
                            {report.summary.mostActiveByChat && (
                                <div className={highlightCard}>
                                    <span className={statLabel}>Mais ativo no chat</span>
                                    <span className={sectionTitleText}>
                                        {report.summary.mostActiveByChat.displayName}
                                    </span>
                                    <span className={statSub}>
                                        {report.summary.mostActiveByChat.messages} mensagens
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className={sectionBlock}>
                        <span className={sectionTitleText}>Por membro</span>
                        {report.members.length === 0 ? (
                            <p className={emptyText}>Nenhum profissional com assinatura ativa no período.</p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Profissional</TableHead>
                                        <TableHead>Plano</TableHead>
                                        <TableHead>Docs</TableHead>
                                        <TableHead>Chat</TableHead>
                                        <TableHead>Imagens</TableHead>
                                        <TableHead>Custo IA</TableHead>
                                        <TableHead>Receita</TableHead>
                                        <TableHead>Margem</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {report.members.map((m) => (
                                        <TableRow key={m.memberId}>
                                            <TableCell>{m.displayName}</TableCell>
                                            <TableCell>{PLAN_LABELS[m.planCode] ?? m.planCode}</TableCell>
                                            <TableCell>{m.docsCount}</TableCell>
                                            <TableCell>{m.chatMessages}</TableCell>
                                            <TableCell>{m.imagesCount}</TableCell>
                                            <TableCell>{formatBRL(m.totalAiCostBrl)}</TableCell>
                                            <TableCell>{formatBRL(m.planRevenueBrl)}</TableCell>
                                            <TableCell>{m.grossMarginPercent.toFixed(1)}%</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
