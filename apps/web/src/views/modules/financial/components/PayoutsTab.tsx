import {useState} from 'react';
import {
    useClosePayout,
    useCreatePayoutRule,
    useDeletePayoutRule,
    useGetCurrentClinicMember,
    useListActiveProcedures,
    useListClinicMembers,
    useListInsurancePlans,
    useListPayoutRules,
    useListPayouts,
    usePreviewPayout,
    type ListPayoutsParams,
    type PayoutBasis,
    type PayoutRuleKind,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {Plus} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Badge} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/componentes/select';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {useCan} from '@/hooks/useCan';
import {formatBRL} from '@/lib/utils';
import {skeletonBlock} from './AccountsTab.styles';
import {MONEY_PATHS, apiErrorToast, formatDate, invalidatePaths, parseAmount, previousMonth} from './finance-shared';
import {
    emptyText,
    formBody,
    formField,
    formFooter,
    formRow,
    row,
    rowInfo,
    rowMeta,
    rowName,
    section,
    sectionHeader,
    sectionSub,
    sectionTitle,
    wrap,
} from './PlansTab.styles';

const ALL = 'all';

export function PayoutsTab() {
    const {t} = useTranslation();
    const canManage = useCan({has: 'payout:manage'});
    const memberQuery = useGetCurrentClinicMember();
    const clinicId = memberQuery.data?.clinicId ?? '';
    const members = useListClinicMembers({clinicId}, {query: {enabled: !!clinicId && canManage}});
    const professionals = (members.data ?? []).filter((member) => member.roles.includes('PROFESSIONAL'));
    const [chosen, setChosen] = useState('');
    const [period, setPeriod] = useState(previousMonth());
    // A professional without manage sees only their own payout.
    const memberId = canManage ? chosen || (professionals[0]?.id ?? '') : (memberQuery.data?.id ?? '');

    return (
        <div className={wrap}>
            <div className={section}>
                <div>
                    <div className={sectionTitle}>{t('finance.payouts.title')}</div>
                    <div className={sectionSub}>{t('finance.payouts.subtitle')}</div>
                </div>
                <div className={formRow}>
                    {canManage && (
                        <div className={formField}>
                            <Label htmlFor="payout-member">{t('finance.payouts.professional')}</Label>
                            <Select value={memberId} onValueChange={setChosen}>
                                <SelectTrigger id="payout-member">
                                    <SelectValue placeholder={t('finance.payouts.chooseProfessional')} />
                                </SelectTrigger>
                                <SelectContent>
                                    {professionals.map((member) => (
                                        <SelectItem key={member.id} value={member.id}>
                                            {member.displayName ?? member.id}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className={formField}>
                        <Label htmlFor="payout-period">{t('finance.payouts.month')}</Label>
                        <Input
                            id="payout-period"
                            type="month"
                            value={period}
                            onChange={(event) => setPeriod(event.target.value)}
                        />
                    </div>
                </div>
            </div>

            {memberId !== '' && canManage && <RulesSection memberId={memberId} clinicId={clinicId} />}
            {memberId !== '' && period !== '' && (
                <PreviewSection memberId={memberId} period={period} canManage={canManage} />
            )}
            {memberId !== '' && <HistorySection memberId={memberId} />}
        </div>
    );
}

function RulesSection({memberId, clinicId}: {memberId: string; clinicId: string}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const rules = useListPayoutRules({memberId});
    const deleteRule = useDeletePayoutRule();
    const [creating, setCreating] = useState(false);

    function handleDelete(ruleId: string) {
        deleteRule.mutate(
            {ruleId},
            {
                onSuccess: () => {
                    toast.success(t('finance.payouts.ruleDeleted'));
                    invalidatePaths(queryClient, ['/api/v1/payout-rules', '/api/v1/payouts']);
                },
                onError: apiErrorToast(t),
            }
        );
    }

    return (
        <div className={section}>
            <div className={sectionHeader}>
                <div>
                    <div className={sectionTitle}>{t('finance.payouts.rulesTitle')}</div>
                    <div className={sectionSub}>{t('finance.payouts.rulesSubtitle')}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
                    <Plus />
                    {t('finance.payouts.newRule')}
                </Button>
            </div>
            {rules.isPending && <Skeleton className={skeletonBlock} />}
            {rules.data && rules.data.length === 0 && <p className={emptyText}>{t('finance.payouts.noRules')}</p>}
            {(rules.data ?? []).map((rule) => (
                <div key={rule.id} className={row}>
                    <div className={rowInfo}>
                        <span className={rowName}>{rule.summary}</span>
                        <span className={rowMeta}>
                            {rule.procedureId === null && rule.insurancePlanId === null
                                ? t('finance.payouts.scopeAll')
                                : t('finance.payouts.scopeSpecific')}
                        </span>
                    </div>
                    <Button
                        size="sm"
                        variant="ghost"
                        disabled={deleteRule.isPending}
                        onClick={() => handleDelete(rule.id)}
                    >
                        {t('finance.remove')}
                    </Button>
                </div>
            ))}
            {creating && <RuleDialog memberId={memberId} clinicId={clinicId} onClose={() => setCreating(false)} />}
        </div>
    );
}

function isKind(value: string): value is PayoutRuleKind {
    return value === 'PERCENT' || value === 'FIXED';
}

function isBasis(value: string): value is PayoutBasis {
    return value === 'GROSS' || value === 'NET';
}

function RuleDialog({memberId, clinicId, onClose}: {memberId: string; clinicId: string; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const createRule = useCreatePayoutRule();
    const procedures = useListActiveProcedures();
    const plans = useListInsurancePlans(clinicId, {query: {enabled: !!clinicId}});
    const [kind, setKind] = useState<PayoutRuleKind>('PERCENT');
    const [basis, setBasis] = useState<PayoutBasis>('GROSS');
    const [value, setValue] = useState('');
    const [procedureId, setProcedureId] = useState(ALL);
    const [planId, setPlanId] = useState(ALL);

    function handleSave() {
        const amount = parseAmount(value);

        if (Number.isNaN(amount) || amount <= 0 || (kind === 'PERCENT' && amount > 100)) {
            toast.error(t('errors.payout.invalid_rule'));

            return;
        }

        createRule.mutate(
            {
                data: {
                    memberId,
                    procedureId: procedureId === ALL ? null : procedureId,
                    insurancePlanId: planId === ALL ? null : planId,
                    kind,
                    percent: kind === 'PERCENT' ? amount : null,
                    fixedBrl: kind === 'FIXED' ? amount : null,
                    basis,
                },
            },
            {
                onSuccess: () => {
                    toast.success(t('finance.saved'));
                    invalidatePaths(queryClient, ['/api/v1/payout-rules', '/api/v1/payouts']);
                    onClose();
                },
                onError: apiErrorToast(t),
            }
        );
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('finance.payouts.newRule')}</DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="rule-kind">{t('finance.payouts.kind')}</Label>
                            <Select value={kind} onValueChange={(next) => isKind(next) && setKind(next)}>
                                <SelectTrigger id="rule-kind">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="PERCENT">{t('finance.payouts.kinds.PERCENT')}</SelectItem>
                                    <SelectItem value="FIXED">{t('finance.payouts.kinds.FIXED')}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={formField}>
                            <Label htmlFor="rule-value">
                                {kind === 'PERCENT' ? t('finance.payouts.percent') : t('finance.payouts.fixed')}
                            </Label>
                            <Input
                                id="rule-value"
                                inputMode="decimal"
                                value={value}
                                onChange={(event) => setValue(event.target.value)}
                            />
                        </div>
                    </div>
                    <div className={formField}>
                        <Label htmlFor="rule-basis">{t('finance.payouts.basis')}</Label>
                        <Select value={basis} onValueChange={(next) => isBasis(next) && setBasis(next)}>
                            <SelectTrigger id="rule-basis">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="GROSS">{t('finance.payouts.bases.GROSS')}</SelectItem>
                                <SelectItem value="NET">{t('finance.payouts.bases.NET')}</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="rule-procedure">{t('finance.payouts.procedure')}</Label>
                            <Select value={procedureId} onValueChange={setProcedureId}>
                                <SelectTrigger id="rule-procedure">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL}>{t('finance.payouts.any')}</SelectItem>
                                    {(procedures.data ?? []).map((procedure) => (
                                        <SelectItem key={procedure.id} value={procedure.id}>
                                            {procedure.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={formField}>
                            <Label htmlFor="rule-plan">{t('finance.payouts.plan')}</Label>
                            <Select value={planId} onValueChange={setPlanId}>
                                <SelectTrigger id="rule-plan">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={ALL}>{t('finance.payouts.any')}</SelectItem>
                                    {(plans.data ?? []).map((plan) => (
                                        <SelectItem key={plan.id} value={plan.id}>
                                            {plan.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={createRule.isPending} onClick={handleSave}>
                            {t('appointmentRevenue.accounts.save')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function PreviewSection({memberId, period, canManage}: {memberId: string; period: string; canManage: boolean}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const preview = usePreviewPayout({memberId, period});
    const closePayout = useClosePayout();

    function handleClose() {
        closePayout.mutate(
            {data: {memberId, period}},
            {
                onSuccess: () => {
                    toast.success(t('finance.payouts.closed'));
                    invalidatePaths(queryClient, MONEY_PATHS);
                },
                onError: apiErrorToast(t),
            }
        );
    }

    return (
        <div className={section}>
            <div className={sectionHeader}>
                <div>
                    <div className={sectionTitle}>
                        {t('finance.payouts.previewTitle', {period})}{' '}
                        {preview.data?.closedPayoutId && (
                            <Badge variant="secondary">{t('finance.payouts.alreadyClosed')}</Badge>
                        )}
                    </div>
                    <div className={sectionSub}>{t('finance.payouts.previewHint')}</div>
                </div>
                {canManage && preview.data && preview.data.closedPayoutId === null && (
                    <Button
                        size="sm"
                        disabled={closePayout.isPending || preview.data.totalBrl <= 0}
                        onClick={handleClose}
                    >
                        {t('finance.payouts.close', {total: formatBRL(preview.data.totalBrl)})}
                    </Button>
                )}
            </div>
            {preview.isPending && <Skeleton className={skeletonBlock} />}
            {preview.data && preview.data.items.length === 0 && (
                <p className={emptyText}>{t('finance.payouts.noItems')}</p>
            )}
            {preview.data && preview.data.items.length > 0 && (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('finance.date')}</TableHead>
                            <TableHead>{t('finance.description')}</TableHead>
                            <TableHead>{t('finance.payouts.base')}</TableHead>
                            <TableHead>{t('finance.payouts.rule')}</TableHead>
                            <TableHead>{t('finance.payouts.amount')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {preview.data.items.map((item, index) => (
                            <TableRow key={`${item.appointmentId}-${index}`}>
                                <TableCell>{formatDate(item.occurredAt)}</TableCell>
                                <TableCell>{item.description}</TableCell>
                                <TableCell className={rowMeta}>{formatBRL(item.baseBrl)}</TableCell>
                                <TableCell className={rowMeta}>{item.ruleSummary}</TableCell>
                                <TableCell className={rowMeta}>{formatBRL(item.amountBrl)}</TableCell>
                            </TableRow>
                        ))}
                        <TableRow>
                            <TableCell />
                            <TableCell className={rowName}>{t('finance.payouts.total')}</TableCell>
                            <TableCell />
                            <TableCell />
                            <TableCell className={rowMeta}>{formatBRL(preview.data.totalBrl)}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            )}
        </div>
    );
}

function HistorySection({memberId}: {memberId: string}) {
    const {t} = useTranslation();
    // Orval marks every query filter as required even though the API accepts them as optional.
    const payouts = useListPayouts({memberId} as ListPayoutsParams);

    return (
        <div className={section}>
            <div className={sectionTitle}>{t('finance.payouts.history')}</div>
            {payouts.isPending && <Skeleton className={skeletonBlock} />}
            {payouts.data && payouts.data.length === 0 && <p className={emptyText}>{t('finance.payouts.noHistory')}</p>}
            {(payouts.data ?? []).map((payout) => (
                <div key={payout.id} className={row}>
                    <div className={rowInfo}>
                        <span className={rowName}>
                            {payout.period} · {formatBRL(payout.totalBrl)}{' '}
                            <Badge variant={payout.status === 'CANCELED' ? 'warning' : 'secondary'}>
                                {t(`finance.payouts.statuses.${payout.status}`)}
                            </Badge>
                        </span>
                        <span className={rowMeta}>
                            {t('finance.payouts.closedAt', {date: formatDate(payout.closedAt)})} ·{' '}
                            {t('finance.payouts.paid', {amount: formatBRL(payout.paidBrl)})}
                        </span>
                    </div>
                </div>
            ))}
        </div>
    );
}
