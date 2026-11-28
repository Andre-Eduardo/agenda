import {useState} from 'react';
import {
    useCloseCashier,
    useGetCurrentCashier,
    useListCashiers,
    useListFinancialAccounts,
    useOpenCashier,
    useReconcileCashier,
    useReinforceCashier,
    useWithdrawCashier,
    type Cashier,
    type ListCashiersParams,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {createFileRoute} from '@tanstack/react-router';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Badge, type badgeVariants} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/componentes/select';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {useCan} from '@/hooks/useCan';
import {formatBRL} from '@/lib/utils';
import {Page} from '@/views/components/Page';
import {amountIn, amountOut, skeletonBlock} from '@/views/modules/financial/components/AccountsTab.styles';
import {
    LEDGER_METHODS,
    MONEY_PATHS,
    apiErrorToast,
    formatDate,
    invalidatePaths,
    parseAmount,
} from '@/views/modules/financial/components/finance-shared';
import {
    emptyText,
    formBody,
    formField,
    formFooter,
    rowMeta,
    section,
    sectionHeader,
    sectionSub,
    sectionTitle,
} from '@/views/modules/financial/components/PlansTab.styles';
import {
    declaredGrid,
    differenceText,
    headerActions,
    panel,
    totalCard,
    totalLabel,
    totalsGrid,
    totalValue,
} from './styles';

export const Route = createFileRoute('/_stackedLayout/cashier')({
    component: CashierPage,
});

type BadgeVariant = NonNullable<Parameters<typeof badgeVariants>[0]>['variant'];

const STATUS_BADGE: Record<Cashier['status'], BadgeVariant> = {
    OPEN: 'success',
    CLOSED: 'secondary',
    RECONCILED: 'secondary',
    DIVERGENT: 'warning',
};

type MovementKind = 'reinforce' | 'withdraw';

function CashierPage() {
    const {t} = useTranslation();
    const current = useGetCurrentCashier();
    const canOperate = useCan({has: 'cashier:operate'});
    const [movement, setMovement] = useState<MovementKind | null>(null);
    const [closing, setClosing] = useState(false);
    const cashier = current.data?.cashier ?? null;

    return (
        <Page title={t('finance.cashier.title')} subtitle={t('finance.cashier.subtitle')}>
            <div className={panel}>
                {current.isPending && <Skeleton className={skeletonBlock} />}
                {current.data && !current.data.enabled && <p className={emptyText}>{t('finance.cashier.disabled')}</p>}
                {current.data?.enabled && cashier === null && canOperate && <OpenCashierCard />}
                {current.data?.enabled && cashier === null && !canOperate && (
                    <p className={emptyText}>{t('finance.cashier.noneOpen')}</p>
                )}
                {cashier && (
                    <CurrentCashierCard
                        cashier={cashier}
                        canOperate={canOperate}
                        onMovement={setMovement}
                        onClose={() => setClosing(true)}
                    />
                )}
                <CashierHistory />
            </div>

            {cashier && movement && (
                <MovementDialog cashier={cashier} kind={movement} onClose={() => setMovement(null)} />
            )}
            {cashier && closing && <CloseDialog cashier={cashier} onClose={() => setClosing(false)} />}
        </Page>
    );
}

function OpenCashierCard() {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const openCashier = useOpenCashier();
    const [float, setFloat] = useState('0');

    function handleOpen() {
        const amount = parseAmount(float);

        if (Number.isNaN(amount) || amount < 0) {
            toast.error(t('finance.invalidAmount'));

            return;
        }

        openCashier.mutate(
            {data: {openingFloatBrl: amount}},
            {
                onSuccess: () => {
                    toast.success(t('finance.cashier.opened'));
                    invalidatePaths(queryClient, MONEY_PATHS);
                },
                onError: apiErrorToast(t),
            }
        );
    }

    return (
        <div className={section}>
            <div>
                <div className={sectionTitle}>{t('finance.cashier.openTitle')}</div>
                <div className={sectionSub}>{t('finance.cashier.openHint')}</div>
            </div>
            <div className={formField}>
                <Label htmlFor="cashier-float">{t('finance.cashier.openingFloat')}</Label>
                <Input
                    id="cashier-float"
                    inputMode="decimal"
                    value={float}
                    onChange={(event) => setFloat(event.target.value)}
                />
            </div>
            <div className={formFooter}>
                <Button disabled={openCashier.isPending} onClick={handleOpen}>
                    {t('finance.cashier.open')}
                </Button>
            </div>
        </div>
    );
}

function CurrentCashierCard({
    cashier,
    canOperate,
    onMovement,
    onClose,
}: {
    cashier: Cashier;
    canOperate: boolean;
    onMovement: (kind: MovementKind) => void;
    onClose: () => void;
}) {
    const {t} = useTranslation();

    return (
        <div className={section}>
            <div className={sectionHeader}>
                <div>
                    <div className={sectionTitle}>
                        {t('finance.cashier.currentTitle', {date: formatDate(cashier.businessDate)})}{' '}
                        {cashier.stale && <Badge variant="warning">{t('finance.cashier.stale')}</Badge>}
                    </div>
                    <div className={sectionSub}>
                        {t('finance.cashier.operator', {name: cashier.operatorName ?? '—'})} ·{' '}
                        {new Date(cashier.openedAt).toLocaleTimeString()}
                    </div>
                </div>
                {canOperate && (
                    <div className={headerActions}>
                        <Button size="sm" variant="outline" onClick={() => onMovement('reinforce')}>
                            {t('finance.cashier.reinforce')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => onMovement('withdraw')}>
                            {t('finance.cashier.withdraw')}
                        </Button>
                        <Button size="sm" onClick={onClose}>
                            {t('finance.cashier.close')}
                        </Button>
                    </div>
                )}
            </div>

            <div className={totalsGrid}>
                <div className={totalCard}>
                    <span className={totalLabel}>{t('finance.cashier.openingFloat')}</span>
                    <span className={totalValue}>{formatBRL(cashier.openingFloatBrl)}</span>
                </div>
                <div className={totalCard}>
                    <span className={totalLabel}>{t('finance.cashier.expectedCash')}</span>
                    <span className={totalValue}>{formatBRL(cashier.expectedCashBrl)}</span>
                </div>
                {cashier.totals
                    .filter((total) => total.paymentMethod !== 'CASH')
                    .map((total) => (
                        <div key={total.paymentMethod} className={totalCard}>
                            <span className={totalLabel}>{t(`appointmentRevenue.methods.${total.paymentMethod}`)}</span>
                            <span className={totalValue}>{formatBRL(total.expectedBrl)}</span>
                        </div>
                    ))}
            </div>

            {cashier.movements.length === 0 ? (
                <p className={emptyText}>{t('finance.cashier.noMovements')}</p>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('finance.time')}</TableHead>
                            <TableHead>{t('finance.description')}</TableHead>
                            <TableHead>{t('finance.amount')}</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {cashier.movements.map((item) => (
                            <TableRow key={item.id}>
                                <TableCell>{new Date(item.movedAt).toLocaleTimeString()}</TableCell>
                                <TableCell>
                                    {t(`appointmentRevenue.ledger.categories.${item.category}`)} ·{' '}
                                    {t(`appointmentRevenue.methods.${item.paymentMethod}`)}
                                    {item.reason ? ` · ${item.reason}` : ''}
                                </TableCell>
                                <TableCell className={item.direction === 'OUT' ? amountOut : amountIn}>
                                    {item.direction === 'OUT' ? '−' : '+'}
                                    {formatBRL(item.amountBrl)}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    );
}

function MovementDialog({cashier, kind, onClose}: {cashier: Cashier; kind: MovementKind; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const reinforce = useReinforceCashier();
    const withdraw = useWithdrawCashier();
    const accounts = useListFinancialAccounts({query: {enabled: kind === 'withdraw'}});
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const [destination, setDestination] = useState('none');
    const isPending = reinforce.isPending || withdraw.isPending;

    function handleSave() {
        const value = parseAmount(amount);

        if (Number.isNaN(value) || value <= 0 || reason.trim() === '') {
            toast.error(t('finance.cashier.movementInvalid'));

            return;
        }

        const options = {
            onSuccess: () => {
                toast.success(t('finance.saved'));
                invalidatePaths(queryClient, MONEY_PATHS);
                onClose();
            },
            onError: apiErrorToast(t),
        };

        if (kind === 'reinforce') {
            reinforce.mutate({cashierId: cashier.id, data: {amountBrl: value, reason: reason.trim()}}, options);

            return;
        }

        withdraw.mutate(
            {
                cashierId: cashier.id,
                data: {
                    amountBrl: value,
                    reason: reason.trim(),
                    destinationAccountId: destination === 'none' ? null : destination,
                },
            },
            options
        );
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {kind === 'reinforce' ? t('finance.cashier.reinforce') : t('finance.cashier.withdraw')}
                    </DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    <div className={formField}>
                        <Label htmlFor="cashier-movement-amount">{t('finance.amount')}</Label>
                        <Input
                            id="cashier-movement-amount"
                            inputMode="decimal"
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                        />
                    </div>
                    <div className={formField}>
                        <Label htmlFor="cashier-movement-reason">{t('finance.reason')}</Label>
                        <Input
                            id="cashier-movement-reason"
                            value={reason}
                            maxLength={255}
                            onChange={(event) => setReason(event.target.value)}
                        />
                    </div>
                    {kind === 'withdraw' && (
                        <div className={formField}>
                            <Label htmlFor="cashier-movement-destination">{t('finance.cashier.destination')}</Label>
                            <Select value={destination} onValueChange={setDestination}>
                                <SelectTrigger id="cashier-movement-destination">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">{t('finance.cashier.noDestination')}</SelectItem>
                                    {(accounts.data ?? [])
                                        .filter((account) => account.active && account.id !== cashier.cashAccountId)
                                        .map((account) => (
                                            <SelectItem key={account.id} value={account.id}>
                                                {account.name}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={isPending} onClick={handleSave}>
                            {t('finance.confirm')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function CloseDialog({cashier, onClose}: {cashier: Cashier; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const closeCashier = useCloseCashier();
    const [declared, setDeclared] = useState<Record<string, string>>({});
    const [note, setNote] = useState('');

    function expectedOf(method: string): number {
        if (method === 'CASH') return cashier.expectedCashBrl;

        return cashier.totals.find((total) => total.paymentMethod === method)?.expectedBrl ?? 0;
    }

    function handleClose() {
        const items = [];

        for (const method of LEDGER_METHODS) {
            const raw = declared[method] ?? '';

            if (raw.trim() === '') continue;

            const value = parseAmount(raw);

            if (Number.isNaN(value) || value < 0) {
                toast.error(t('finance.invalidAmount'));

                return;
            }

            items.push({paymentMethod: method, amountBrl: value});
        }

        closeCashier.mutate(
            {cashierId: cashier.id, data: {declared: items, note: note.trim() === '' ? null : note.trim()}},
            {
                onSuccess: (result) => {
                    toast.success(
                        result.status === 'DIVERGENT'
                            ? t('finance.cashier.closedDivergent')
                            : t('finance.cashier.closed')
                    );
                    invalidatePaths(queryClient, MONEY_PATHS);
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
                    <DialogTitle>{t('finance.cashier.close')}</DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    <p className={sectionSub}>{t('finance.cashier.closeHint')}</p>
                    <div className={declaredGrid}>
                        {LEDGER_METHODS.map((method) => (
                            <div key={method} className={formField}>
                                <Label htmlFor={`cashier-declared-${method}`}>
                                    {t(`appointmentRevenue.methods.${method}`)}
                                </Label>
                                <Input
                                    id={`cashier-declared-${method}`}
                                    inputMode="decimal"
                                    placeholder={formatBRL(expectedOf(method))}
                                    value={declared[method] ?? ''}
                                    onChange={(event) => setDeclared({...declared, [method]: event.target.value})}
                                />
                            </div>
                        ))}
                    </div>
                    <div className={formField}>
                        <Label htmlFor="cashier-close-note">{t('finance.notes')}</Label>
                        <Input
                            id="cashier-close-note"
                            value={note}
                            maxLength={500}
                            onChange={(event) => setNote(event.target.value)}
                        />
                    </div>
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={closeCashier.isPending} onClick={handleClose}>
                            {t('finance.cashier.close')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function CashierHistory() {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const canReconcile = useCan({has: 'cashier:reconcile'});
    const reconcile = useReconcileCashier();
    // Orval marks every query filter as required even though the API accepts none.
    const history = useListCashiers({page: 1, pageSize: 20} as ListCashiersParams);

    function handleReconcile(cashierId: string) {
        reconcile.mutate(
            {cashierId, data: {note: null}},
            {
                onSuccess: () => {
                    toast.success(t('finance.cashier.reconciled'));
                    invalidatePaths(queryClient, ['/api/v1/cashiers']);
                },
                onError: apiErrorToast(t),
            }
        );
    }

    const closed = (history.data?.data ?? []).filter((item) => item.status !== 'OPEN');

    return (
        <div className={section}>
            <div className={sectionTitle}>{t('finance.cashier.history')}</div>
            {history.isPending && <Skeleton className={skeletonBlock} />}
            {history.data && closed.length === 0 && <p className={emptyText}>{t('finance.cashier.noHistory')}</p>}
            {closed.length > 0 && (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>{t('finance.date')}</TableHead>
                            <TableHead>{t('finance.cashier.operatorLabel')}</TableHead>
                            <TableHead>{t('finance.status')}</TableHead>
                            <TableHead>{t('finance.cashier.difference')}</TableHead>
                            <TableHead />
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {closed.map((item) => (
                            <TableRow key={item.id}>
                                <TableCell>{formatDate(item.businessDate)}</TableCell>
                                <TableCell>{item.operatorName ?? '—'}</TableCell>
                                <TableCell>
                                    <Badge variant={STATUS_BADGE[item.status]}>
                                        {t(`finance.cashier.statuses.${item.status}`)}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    {item.differenceBrl === null || item.differenceBrl === 0 ? (
                                        <span className={rowMeta}>{formatBRL(0)}</span>
                                    ) : (
                                        <span className={differenceText}>{formatBRL(item.differenceBrl)}</span>
                                    )}
                                </TableCell>
                                <TableCell>
                                    {canReconcile && item.status !== 'RECONCILED' && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            disabled={reconcile.isPending}
                                            onClick={() => handleReconcile(item.id)}
                                        >
                                            {t('finance.cashier.reconcile')}
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </div>
    );
}
