import {useState} from 'react';
import {
    useCreateCardFeeRule,
    useDeleteCardFeeRule,
    useListCardFeeRules,
    useListCardReceivables,
    useListFinancialAccounts,
    useSettleCardReceivables,
    useUpdateCardFeeRule,
    type CardFeeRule,
    type CreateCardFeeRuleDtoPaymentMethod,
    type ListCardReceivablesParams,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {Plus} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/componentes/select';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {useCan} from '@/hooks/useCan';
import {formatBRL} from '@/lib/utils';
import {Can} from '@/views/components/Can';
import {skeletonBlock} from './AccountsTab.styles';
import {MONEY_PATHS, apiErrorToast, formatDate, invalidatePaths, parseAmount} from './finance-shared';
import {
    emptyText,
    formBody,
    formField,
    formFooter,
    formRow,
    row,
    rowActions,
    rowInfo,
    rowMeta,
    rowName,
    section,
    sectionHeader,
    sectionSub,
    sectionTitle,
    wrap,
} from './PlansTab.styles';

function isCardMethod(value: string): value is CreateCardFeeRuleDtoPaymentMethod {
    return value === 'CREDIT_CARD' || value === 'DEBIT_CARD';
}

export function CardsTab() {
    return (
        <div className={wrap}>
            <FeeRulesSection />
            <ReceivablesSection />
        </div>
    );
}

function FeeRulesSection() {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const rules = useListCardFeeRules();
    const deleteRule = useDeleteCardFeeRule();
    const [editing, setEditing] = useState<CardFeeRule | 'new' | null>(null);

    function handleDelete(rule: CardFeeRule) {
        deleteRule.mutate(
            {ruleId: rule.id},
            {
                onSuccess: () => {
                    toast.success(t('finance.cards.ruleDeleted'));
                    invalidatePaths(queryClient, ['/api/v1/card-fee-rules']);
                },
                onError: apiErrorToast(t),
            }
        );
    }

    return (
        <div className={section}>
            <div className={sectionHeader}>
                <div>
                    <div className={sectionTitle}>{t('finance.cards.feesTitle')}</div>
                    <div className={sectionSub}>{t('finance.cards.feesSubtitle')}</div>
                </div>
                <Can
                    has="financial-account:manage"
                    granted={
                        <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
                            <Plus />
                            {t('finance.cards.newFee')}
                        </Button>
                    }
                />
            </div>
            {rules.isPending && <Skeleton className={skeletonBlock} />}
            {rules.data && rules.data.length === 0 && <p className={emptyText}>{t('finance.cards.noFees')}</p>}
            {(rules.data ?? []).map((rule) => (
                <div key={rule.id} className={row}>
                    <div className={rowInfo}>
                        <span className={rowName}>
                            {rule.accountName ?? '—'} · {t(`appointmentRevenue.methods.${rule.paymentMethod}`)} ·{' '}
                            {t('finance.cards.installmentsCount', {count: rule.installments})}
                        </span>
                        <span className={rowMeta}>
                            {t('finance.cards.feeSummary', {
                                percent: rule.feePercent.toLocaleString(undefined, {maximumFractionDigits: 2}),
                                days: rule.settlementDays,
                            })}
                        </span>
                    </div>
                    <Can
                        has="financial-account:manage"
                        granted={
                            <div className={rowActions}>
                                <Button size="sm" variant="ghost" onClick={() => setEditing(rule)}>
                                    {t('finance.edit')}
                                </Button>
                                <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={deleteRule.isPending}
                                    onClick={() => handleDelete(rule)}
                                >
                                    {t('finance.remove')}
                                </Button>
                            </div>
                        }
                    />
                </div>
            ))}
            {editing !== null && (
                <FeeRuleDialog rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
            )}
        </div>
    );
}

function FeeRuleDialog({rule, onClose}: {rule: CardFeeRule | null; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const accounts = useListFinancialAccounts();
    const createRule = useCreateCardFeeRule();
    const updateRule = useUpdateCardFeeRule();
    const cardAccounts = (accounts.data ?? []).filter((account) => account.type === 'CARD_MACHINE' && account.active);
    const [accountId, setAccountId] = useState(rule?.accountId ?? '');
    const [method, setMethod] = useState<CreateCardFeeRuleDtoPaymentMethod>(
        rule && isCardMethod(rule.paymentMethod) ? rule.paymentMethod : 'CREDIT_CARD'
    );
    const [installments, setInstallments] = useState(String(rule?.installments ?? 1));
    const [percent, setPercent] = useState(rule ? String(rule.feePercent) : '');
    const [days, setDays] = useState(String(rule?.settlementDays ?? 30));

    function done() {
        toast.success(t('finance.saved'));
        invalidatePaths(queryClient, ['/api/v1/card-fee-rules']);
        onClose();
    }

    function handleSave() {
        const feePercent = parseAmount(percent);
        const settlementDays = Number(days);
        const count = Number(installments);

        if (
            Number.isNaN(feePercent) ||
            feePercent < 0 ||
            feePercent >= 100 ||
            !Number.isInteger(settlementDays) ||
            settlementDays < 0 ||
            !Number.isInteger(count) ||
            count < 1
        ) {
            toast.error(t('errors.card_fee_rule.invalid'));

            return;
        }

        if (rule) {
            updateRule.mutate(
                {ruleId: rule.id, data: {feePercent, settlementDays}},
                {onSuccess: done, onError: apiErrorToast(t)}
            );

            return;
        }

        if (accountId === '') {
            toast.error(t('errors.card_fee_rule.card_account_required'));

            return;
        }

        createRule.mutate(
            {data: {accountId, paymentMethod: method, installments: count, feePercent, settlementDays}},
            {onSuccess: done, onError: apiErrorToast(t)}
        );
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{rule ? t('finance.edit') : t('finance.cards.newFee')}</DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    {!rule && (
                        <>
                            <div className={formField}>
                                <Label htmlFor="fee-account">{t('finance.cards.machine')}</Label>
                                <Select value={accountId} onValueChange={setAccountId}>
                                    <SelectTrigger id="fee-account">
                                        <SelectValue placeholder={t('finance.cards.chooseMachine')} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {cardAccounts.map((account) => (
                                            <SelectItem key={account.id} value={account.id}>
                                                {account.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                {accounts.data && cardAccounts.length === 0 && (
                                    <span className={rowMeta}>{t('finance.cards.noMachine')}</span>
                                )}
                            </div>
                            <div className={formRow}>
                                <div className={formField}>
                                    <Label htmlFor="fee-method">{t('finance.method')}</Label>
                                    <Select
                                        value={method}
                                        onValueChange={(value) => isCardMethod(value) && setMethod(value)}
                                    >
                                        <SelectTrigger id="fee-method">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="CREDIT_CARD">
                                                {t('appointmentRevenue.methods.CREDIT_CARD')}
                                            </SelectItem>
                                            <SelectItem value="DEBIT_CARD">
                                                {t('appointmentRevenue.methods.DEBIT_CARD')}
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className={formField}>
                                    <Label htmlFor="fee-installments">{t('finance.installments')}</Label>
                                    <Input
                                        id="fee-installments"
                                        type="number"
                                        min={1}
                                        max={24}
                                        value={installments}
                                        onChange={(event) => setInstallments(event.target.value)}
                                    />
                                </div>
                            </div>
                        </>
                    )}
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="fee-percent">{t('finance.cards.feePercent')}</Label>
                            <Input
                                id="fee-percent"
                                inputMode="decimal"
                                value={percent}
                                onChange={(event) => setPercent(event.target.value)}
                            />
                        </div>
                        <div className={formField}>
                            <Label htmlFor="fee-days">{t('finance.cards.settlementDays')}</Label>
                            <Input
                                id="fee-days"
                                type="number"
                                min={0}
                                value={days}
                                onChange={(event) => setDays(event.target.value)}
                            />
                        </div>
                    </div>
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={createRule.isPending || updateRule.isPending} onClick={handleSave}>
                            {t('appointmentRevenue.accounts.save')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ReceivablesSection() {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const canSettle = useCan({has: 'financial-account:manage'});
    const settle = useSettleCardReceivables();
    // Orval marks every query filter as required even though the API accepts them as optional.
    const receivables = useListCardReceivables({
        status: 'PENDING',
        page: 1,
        pageSize: 100,
    } as ListCardReceivablesParams);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const items = receivables.data?.data ?? [];
    const selectedTotal = items.filter((item) => selected.has(item.id)).reduce((sum, item) => sum + item.netBrl, 0);

    function toggle(id: string) {
        const next = new Set(selected);

        if (next.has(id)) next.delete(id);
        else next.add(id);

        setSelected(next);
    }

    function handleSettle() {
        settle.mutate(
            {data: {receivableIds: [...selected]}},
            {
                onSuccess: () => {
                    toast.success(t('finance.cards.settled'));
                    setSelected(new Set());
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
                    <div className={sectionTitle}>{t('finance.cards.receivablesTitle')}</div>
                    <div className={sectionSub}>{t('finance.cards.receivablesSubtitle')}</div>
                </div>
                {canSettle && (
                    <Button size="sm" disabled={selected.size === 0 || settle.isPending} onClick={handleSettle}>
                        {t('finance.cards.settleSelected', {total: formatBRL(selectedTotal)})}
                    </Button>
                )}
            </div>
            {receivables.isPending && <Skeleton className={skeletonBlock} />}
            {receivables.data && items.length === 0 && <p className={emptyText}>{t('finance.cards.noReceivables')}</p>}
            {items.length > 0 && (
                <Table>
                    <TableHeader>
                        <TableRow>
                            {canSettle && <TableHead />}
                            <TableHead>{t('finance.cards.expectedAt')}</TableHead>
                            <TableHead>{t('finance.cards.machine')}</TableHead>
                            <TableHead>{t('finance.installments')}</TableHead>
                            <TableHead>{t('finance.cards.gross')}</TableHead>
                            <TableHead>{t('finance.cards.fee')}</TableHead>
                            <TableHead>{t('finance.cards.net')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {items.map((item) => (
                            <TableRow key={item.id}>
                                {canSettle && (
                                    <TableCell>
                                        <input
                                            type="checkbox"
                                            aria-label={t('finance.cards.select')}
                                            checked={selected.has(item.id)}
                                            onChange={() => toggle(item.id)}
                                        />
                                    </TableCell>
                                )}
                                <TableCell>{formatDate(item.expectedAt)}</TableCell>
                                <TableCell>
                                    {item.accountName ?? '—'} · {t(`appointmentRevenue.methods.${item.paymentMethod}`)}
                                </TableCell>
                                <TableCell className={rowMeta}>
                                    {item.installmentNumber}/{item.installmentCount}
                                </TableCell>
                                <TableCell className={rowMeta}>{formatBRL(item.grossBrl)}</TableCell>
                                <TableCell className={rowMeta}>{formatBRL(item.feeBrl)}</TableCell>
                                <TableCell className={rowMeta}>{formatBRL(item.netBrl)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    );
}
