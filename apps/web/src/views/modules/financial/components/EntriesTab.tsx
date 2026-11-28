import {useState} from 'react';
import {
    useCancelFinancialEntry,
    useCreateFinancialCategory,
    useCreateFinancialEntry,
    useListFinancialAccounts,
    useListFinancialCategories,
    useListFinancialEntries,
    useSettleFinancialEntry,
    useUpdateFinancialCategory,
    type CreateFinancialEntryDto,
    type FinancialCategory,
    type FinancialEntry,
    type ListFinancialEntriesParams,
} from '@agenda-app/client';
import {useQueryClient} from '@tanstack/react-query';
import {Plus} from 'lucide-react';
import {useTranslation} from 'react-i18next';
import {toast} from 'sonner';
import {Badge, type badgeVariants} from '@/components/ui/componentes/badge';
import {Button} from '@/components/ui/componentes/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/componentes/dialog';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {SegmentedControl, SegmentedControlItem} from '@/components/ui/componentes/segmented-control';
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/componentes/select';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {useCan} from '@/hooks/useCan';
import {formatBRL} from '@/lib/utils';
import {Can} from '@/views/components/Can';
import {skeletonBlock, statementFooter} from './AccountsTab.styles';
import {
    LEDGER_METHODS,
    MONEY_PATHS,
    apiErrorToast,
    formatDate,
    invalidatePaths,
    isLedgerMethod,
    parseAmount,
    startOfDay,
    toDateInput,
    type LedgerMethod,
} from './finance-shared';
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

const PAGE_SIZE = 20;

type Direction = FinancialEntry['direction'];
type BadgeVariant = NonNullable<Parameters<typeof badgeVariants>[0]>['variant'];

const STATUS_BADGE: Record<FinancialEntry['status'], BadgeVariant> = {
    OPEN: 'secondary',
    PARTIAL: 'warning',
    SETTLED: 'success',
    OVERDUE: 'destructive',
    CANCELED: 'secondary',
};

const MANUAL_ORIGINS = new Set(['EXPENSE', 'OTHER_INCOME']);

function isDirection(value: string): value is Direction {
    return value === 'RECEIVABLE' || value === 'PAYABLE';
}

export function EntriesTab() {
    const {t} = useTranslation();
    const [direction, setDirection] = useState<Direction>('PAYABLE');
    const [openOnly, setOpenOnly] = useState(true);
    const [page, setPage] = useState(1);
    const [creating, setCreating] = useState(false);
    const [settling, setSettling] = useState<FinancialEntry | null>(null);
    // Orval marks every query filter as required even though the API accepts them as optional.
    const entries = useListFinancialEntries({
        direction,
        ...(openOnly ? {openOnly: 'true'} : {}),
        page,
        pageSize: PAGE_SIZE,
    } as ListFinancialEntriesParams);
    const totalPages = Math.max(1, Math.ceil((entries.data?.totalCount ?? 0) / PAGE_SIZE));

    return (
        <div className={wrap}>
            <div className={section}>
                <div className={sectionHeader}>
                    <div>
                        <div className={sectionTitle}>{t('finance.entries.title')}</div>
                        <div className={sectionSub}>{t('finance.entries.subtitle')}</div>
                    </div>
                    <Can
                        has="financial-entry:manage"
                        granted={
                            <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
                                <Plus />
                                {t('finance.entries.new')}
                            </Button>
                        }
                    />
                </div>

                <div className={formRow}>
                    <SegmentedControl
                        value={direction}
                        onValueChange={(value) => {
                            if (!isDirection(value)) return;

                            setDirection(value);
                            setPage(1);
                        }}
                    >
                        <SegmentedControlItem value="PAYABLE">{t('finance.entries.payables')}</SegmentedControlItem>
                        <SegmentedControlItem value="RECEIVABLE">
                            {t('finance.entries.receivables')}
                        </SegmentedControlItem>
                    </SegmentedControl>
                    <SegmentedControl
                        value={openOnly ? 'open' : 'all'}
                        onValueChange={(value) => {
                            setOpenOnly(value === 'open');
                            setPage(1);
                        }}
                    >
                        <SegmentedControlItem value="open">{t('finance.entries.openOnly')}</SegmentedControlItem>
                        <SegmentedControlItem value="all">{t('finance.entries.all')}</SegmentedControlItem>
                    </SegmentedControl>
                </div>

                {entries.isPending && <Skeleton className={skeletonBlock} />}
                {entries.data && entries.data.data.length === 0 && (
                    <p className={emptyText}>{t('finance.entries.empty')}</p>
                )}
                {entries.data && entries.data.data.length > 0 && (
                    <EntriesTable entries={entries.data.data} onSettle={setSettling} />
                )}

                {totalPages > 1 && (
                    <div className={statementFooter}>
                        <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                            {t('appointmentRevenue.accounts.previous')}
                        </Button>
                        <span className={rowMeta}>
                            {t('appointmentRevenue.accounts.pagination', {page, totalPages})}
                        </span>
                        <Button
                            size="sm"
                            variant="ghost"
                            disabled={page >= totalPages}
                            onClick={() => setPage(page + 1)}
                        >
                            {t('appointmentRevenue.accounts.next')}
                        </Button>
                    </div>
                )}
            </div>

            <CategoriesSection />

            {creating && <EntryDialog direction={direction} onClose={() => setCreating(false)} />}
            {settling && <SettleDialog entry={settling} onClose={() => setSettling(null)} />}
        </div>
    );
}

function EntriesTable({entries, onSettle}: {entries: FinancialEntry[]; onSettle: (entry: FinancialEntry) => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const canSettle = useCan({has: 'financial-entry:settle'});
    const canManage = useCan({has: 'financial-entry:manage'});
    const cancelEntry = useCancelFinancialEntry();

    function handleCancel(entry: FinancialEntry) {
        cancelEntry.mutate(
            {entryId: entry.id},
            {
                onSuccess: () => {
                    toast.success(t('finance.entries.canceled'));
                    invalidatePaths(queryClient, MONEY_PATHS);
                },
                onError: apiErrorToast(t),
            }
        );
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>{t('finance.entries.due')}</TableHead>
                    <TableHead>{t('finance.description')}</TableHead>
                    <TableHead>{t('finance.status')}</TableHead>
                    <TableHead>{t('finance.amount')}</TableHead>
                    <TableHead>{t('finance.entries.remaining')}</TableHead>
                    <TableHead />
                </TableRow>
            </TableHeader>
            <TableBody>
                {entries.map((entry) => (
                    <TableRow key={entry.id}>
                        <TableCell>{formatDate(entry.dueDate ?? entry.competencyDate)}</TableCell>
                        <TableCell>
                            <div className={rowInfo}>
                                <span className={rowName}>
                                    {entry.description}
                                    {entry.seriesCount !== null && ` (${entry.seriesNumber ?? 1}/${entry.seriesCount})`}
                                </span>
                                <span className={rowMeta}>
                                    {[entry.categoryName, entry.counterparty].filter(Boolean).join(' · ') ||
                                        t(`finance.entries.origins.${entry.originType}`)}
                                </span>
                            </div>
                        </TableCell>
                        <TableCell>
                            <Badge variant={STATUS_BADGE[entry.status]}>
                                {t(`finance.entries.statuses.${entry.status}`)}
                            </Badge>
                        </TableCell>
                        <TableCell className={rowMeta}>{formatBRL(entry.amountBrl)}</TableCell>
                        <TableCell className={rowMeta}>{formatBRL(entry.remainingBrl)}</TableCell>
                        <TableCell>
                            <div className={rowActions}>
                                {canSettle && entry.remainingBrl > 0 && entry.status !== 'CANCELED' && (
                                    <Button size="sm" variant="ghost" onClick={() => onSettle(entry)}>
                                        {entry.direction === 'PAYABLE'
                                            ? t('finance.entries.pay')
                                            : t('finance.entries.receive')}
                                    </Button>
                                )}
                                {canManage &&
                                    MANUAL_ORIGINS.has(entry.originType) &&
                                    entry.settledBrl === 0 &&
                                    entry.status !== 'CANCELED' && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            disabled={cancelEntry.isPending}
                                            onClick={() => handleCancel(entry)}
                                        >
                                            {t('finance.entries.cancel')}
                                        </Button>
                                    )}
                            </div>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

type SeriesChoice = 'single' | 'INSTALLMENTS' | 'MONTHLY';

function isSeriesChoice(value: string): value is SeriesChoice {
    return value === 'single' || value === 'INSTALLMENTS' || value === 'MONTHLY';
}

function EntryDialog({direction, onClose}: {direction: Direction; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const createEntry = useCreateFinancialEntry();
    const categories = useListFinancialCategories();
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [dueDate, setDueDate] = useState(toDateInput(new Date()));
    const [categoryId, setCategoryId] = useState('none');
    const [counterparty, setCounterparty] = useState('');
    const [series, setSeries] = useState<SeriesChoice>('single');
    const [count, setCount] = useState('2');
    const [paidNow, setPaidNow] = useState<LedgerMethod | 'no'>('no');
    const kind = direction === 'PAYABLE' ? 'EXPENSE' : 'INCOME';

    function handleSave() {
        const value = parseAmount(amount);
        const seriesCount = Number(count);

        if (description.trim() === '' || Number.isNaN(value) || value <= 0 || dueDate === '') {
            toast.error(t('finance.entries.invalid'));

            return;
        }

        if (series !== 'single' && (!Number.isInteger(seriesCount) || seriesCount < 2 || seriesCount > 120)) {
            toast.error(t('errors.financial_entry.invalid_series'));

            return;
        }

        const date = startOfDay(dueDate);
        const data: CreateFinancialEntryDto = {
            direction,
            description: description.trim(),
            amountBrl: value,
            competencyDate: date,
            dueDate: date,
            categoryId: categoryId === 'none' ? null : categoryId,
            counterparty: counterparty.trim() === '' ? null : counterparty.trim(),
            series: series === 'single' ? null : {kind: series, count: seriesCount},
            settleNow: paidNow === 'no' ? null : [{paymentMethod: paidNow, amountBrl: firstInstallment(value)}],
        };

        createEntry.mutate(
            {data},
            {
                onSuccess: () => {
                    toast.success(t('finance.entries.created'));
                    invalidatePaths(queryClient, MONEY_PATHS);
                    onClose();
                },
                onError: apiErrorToast(t),
            }
        );
    }

    /** Valor da primeira parcela (a que leva os centavos que sobram), que é a baixada agora. */
    function firstInstallment(total: number): number {
        if (series !== 'INSTALLMENTS') return total;

        const cents = Math.round(total * 100);
        const each = Math.floor(cents / Number(count));

        return (cents - each * (Number(count) - 1)) / 100;
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>
                        {direction === 'PAYABLE' ? t('finance.entries.newPayable') : t('finance.entries.newReceivable')}
                    </DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    <div className={formField}>
                        <Label htmlFor="entry-description">{t('finance.description')}</Label>
                        <Input
                            id="entry-description"
                            value={description}
                            maxLength={255}
                            onChange={(event) => setDescription(event.target.value)}
                        />
                    </div>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="entry-amount">
                                {series === 'INSTALLMENTS' ? t('finance.entries.totalAmount') : t('finance.amount')}
                            </Label>
                            <Input
                                id="entry-amount"
                                inputMode="decimal"
                                value={amount}
                                onChange={(event) => setAmount(event.target.value)}
                            />
                        </div>
                        <div className={formField}>
                            <Label htmlFor="entry-due">{t('finance.entries.due')}</Label>
                            <Input
                                id="entry-due"
                                type="date"
                                value={dueDate}
                                onChange={(event) => setDueDate(event.target.value)}
                            />
                        </div>
                    </div>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="entry-category">{t('finance.entries.category')}</Label>
                            <Select value={categoryId} onValueChange={setCategoryId}>
                                <SelectTrigger id="entry-category">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">{t('finance.entries.noCategory')}</SelectItem>
                                    {(categories.data ?? [])
                                        .filter((category) => category.kind === kind && category.active)
                                        .map((category) => (
                                            <SelectItem key={category.id} value={category.id}>
                                                {category.name}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={formField}>
                            <Label htmlFor="entry-counterparty">
                                {direction === 'PAYABLE' ? t('finance.entries.supplier') : t('finance.entries.payer')}
                            </Label>
                            <Input
                                id="entry-counterparty"
                                value={counterparty}
                                maxLength={255}
                                onChange={(event) => setCounterparty(event.target.value)}
                            />
                        </div>
                    </div>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="entry-series">{t('finance.entries.repeat')}</Label>
                            <Select value={series} onValueChange={(value) => isSeriesChoice(value) && setSeries(value)}>
                                <SelectTrigger id="entry-series">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="single">{t('finance.entries.single')}</SelectItem>
                                    <SelectItem value="INSTALLMENTS">{t('finance.entries.installments')}</SelectItem>
                                    <SelectItem value="MONTHLY">{t('finance.entries.monthly')}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {series !== 'single' && (
                            <div className={formField}>
                                <Label htmlFor="entry-count">{t('finance.entries.count')}</Label>
                                <Input
                                    id="entry-count"
                                    type="number"
                                    min={2}
                                    max={120}
                                    value={count}
                                    onChange={(event) => setCount(event.target.value)}
                                />
                            </div>
                        )}
                    </div>
                    <div className={formField}>
                        <Label htmlFor="entry-paid-now">
                            {direction === 'PAYABLE' ? t('finance.entries.paidNow') : t('finance.entries.receivedNow')}
                        </Label>
                        <Select
                            value={paidNow}
                            onValueChange={(value) => setPaidNow(isLedgerMethod(value) ? value : 'no')}
                        >
                            <SelectTrigger id="entry-paid-now">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="no">{t('finance.entries.notYet')}</SelectItem>
                                {LEDGER_METHODS.map((method) => (
                                    <SelectItem key={method} value={method}>
                                        {t(`appointmentRevenue.methods.${method}`)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={createEntry.isPending} onClick={handleSave}>
                            {t('finance.entries.create')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function SettleDialog({entry, onClose}: {entry: FinancialEntry; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const settle = useSettleFinancialEntry();
    const accounts = useListFinancialAccounts();
    const [method, setMethod] = useState<LedgerMethod>('PIX');
    const [amount, setAmount] = useState(String(entry.remainingBrl));
    const [accountId, setAccountId] = useState('default');
    const [installments, setInstallments] = useState('1');
    const [settledAt, setSettledAt] = useState(toDateInput(new Date()));
    const isCard = method === 'CREDIT_CARD' || method === 'DEBIT_CARD';

    function handleSettle() {
        const value = parseAmount(amount);

        if (Number.isNaN(value) || value <= 0) {
            toast.error(t('finance.invalidAmount'));

            return;
        }

        const today = toDateInput(new Date());

        settle.mutate(
            {
                entryId: entry.id,
                data: {
                    parts: [
                        {
                            paymentMethod: method,
                            amountBrl: value,
                            accountId: accountId === 'default' ? null : accountId,
                            installments: isCard && entry.direction === 'RECEIVABLE' ? Number(installments) : null,
                        },
                    ],
                    settledAt: settledAt === '' || settledAt === today ? null : startOfDay(settledAt),
                },
            },
            {
                onSuccess: () => {
                    toast.success(t('finance.saved'));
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
                    <DialogTitle>
                        {entry.direction === 'PAYABLE' ? t('finance.entries.pay') : t('finance.entries.receive')} ·{' '}
                        {entry.description}
                    </DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="settle-method">{t('finance.method')}</Label>
                            <Select value={method} onValueChange={(value) => isLedgerMethod(value) && setMethod(value)}>
                                <SelectTrigger id="settle-method">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {LEDGER_METHODS.map((code) => (
                                        <SelectItem key={code} value={code}>
                                            {t(`appointmentRevenue.methods.${code}`)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={formField}>
                            <Label htmlFor="settle-amount">{t('finance.amount')}</Label>
                            <Input
                                id="settle-amount"
                                inputMode="decimal"
                                value={amount}
                                onChange={(event) => setAmount(event.target.value)}
                            />
                        </div>
                    </div>
                    <div className={formRow}>
                        <div className={formField}>
                            <Label htmlFor="settle-account">{t('finance.account')}</Label>
                            <Select value={accountId} onValueChange={setAccountId}>
                                <SelectTrigger id="settle-account">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="default">{t('finance.defaultAccount')}</SelectItem>
                                    {(accounts.data ?? [])
                                        .filter((account) => account.active)
                                        .map((account) => (
                                            <SelectItem key={account.id} value={account.id}>
                                                {account.name}
                                            </SelectItem>
                                        ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className={formField}>
                            <Label htmlFor="settle-date">{t('finance.date')}</Label>
                            <Input
                                id="settle-date"
                                type="date"
                                value={settledAt}
                                onChange={(event) => setSettledAt(event.target.value)}
                            />
                        </div>
                    </div>
                    {isCard && entry.direction === 'RECEIVABLE' && (
                        <div className={formField}>
                            <Label htmlFor="settle-installments">{t('finance.installments')}</Label>
                            <Input
                                id="settle-installments"
                                type="number"
                                min={1}
                                max={24}
                                value={installments}
                                onChange={(event) => setInstallments(event.target.value)}
                            />
                        </div>
                    )}
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={settle.isPending} onClick={handleSettle}>
                            {t('finance.confirm')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function CategoriesSection() {
    const {t} = useTranslation();
    const categories = useListFinancialCategories();
    const [editing, setEditing] = useState<FinancialCategory | 'new' | null>(null);

    return (
        <div className={section}>
            <div className={sectionHeader}>
                <div>
                    <div className={sectionTitle}>{t('finance.categories.title')}</div>
                    <div className={sectionSub}>{t('finance.categories.subtitle')}</div>
                </div>
                <Can
                    has="financial-entry:manage"
                    granted={
                        <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
                            <Plus />
                            {t('finance.categories.new')}
                        </Button>
                    }
                />
            </div>
            {categories.isPending && <Skeleton className={skeletonBlock} />}
            {(categories.data ?? []).map((category) => (
                <div key={category.id} className={row}>
                    <div className={rowInfo}>
                        <span className={rowName}>
                            {category.name}{' '}
                            {category.isSystem && <Badge variant="secondary">{t('finance.categories.system')}</Badge>}{' '}
                            {!category.active && (
                                <Badge variant="warning">{t('appointmentRevenue.accounts.inactive')}</Badge>
                            )}
                        </span>
                        <span className={rowMeta}>{t(`finance.categories.kinds.${category.kind}`)}</span>
                    </div>
                    {!category.isSystem && (
                        <Can
                            has="financial-entry:manage"
                            granted={
                                <Button size="sm" variant="ghost" onClick={() => setEditing(category)}>
                                    {t('finance.edit')}
                                </Button>
                            }
                        />
                    )}
                </div>
            ))}
            {editing !== null && (
                <CategoryDialog category={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
            )}
        </div>
    );
}

type CategoryKind = FinancialCategory['kind'];

function isCategoryKind(value: string): value is CategoryKind {
    return value === 'INCOME' || value === 'EXPENSE';
}

function CategoryDialog({category, onClose}: {category: FinancialCategory | null; onClose: () => void}) {
    const {t} = useTranslation();
    const queryClient = useQueryClient();
    const createCategory = useCreateFinancialCategory();
    const updateCategory = useUpdateFinancialCategory();
    const [name, setName] = useState(category?.name ?? '');
    const [kind, setKind] = useState<CategoryKind>(category?.kind ?? 'EXPENSE');
    const [active, setActive] = useState(category?.active ?? true);

    function done() {
        toast.success(t('finance.saved'));
        invalidatePaths(queryClient, ['/api/v1/financial-categories']);
        onClose();
    }

    function handleSave() {
        const trimmed = name.trim();

        if (trimmed === '') {
            toast.error(t('errors.financial_category.name_required'));

            return;
        }

        if (category) {
            updateCategory.mutate(
                {categoryId: category.id, data: {name: trimmed, active}},
                {onSuccess: done, onError: apiErrorToast(t)}
            );

            return;
        }

        createCategory.mutate({data: {name: trimmed, kind}}, {onSuccess: done, onError: apiErrorToast(t)});
    }

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{category ? t('finance.edit') : t('finance.categories.new')}</DialogTitle>
                </DialogHeader>
                <div className={formBody}>
                    <div className={formField}>
                        <Label htmlFor="category-name">{t('finance.name')}</Label>
                        <Input
                            id="category-name"
                            value={name}
                            maxLength={120}
                            onChange={(event) => setName(event.target.value)}
                        />
                    </div>
                    {category ? (
                        <SegmentedControl
                            value={active ? 'on' : 'off'}
                            onValueChange={(value) => setActive(value === 'on')}
                        >
                            <SegmentedControlItem value="on">
                                {t('appointmentRevenue.accounts.activate')}
                            </SegmentedControlItem>
                            <SegmentedControlItem value="off">
                                {t('appointmentRevenue.accounts.deactivate')}
                            </SegmentedControlItem>
                        </SegmentedControl>
                    ) : (
                        <div className={formField}>
                            <Label htmlFor="category-kind">{t('finance.categories.kind')}</Label>
                            <Select value={kind} onValueChange={(value) => isCategoryKind(value) && setKind(value)}>
                                <SelectTrigger id="category-kind">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="EXPENSE">{t('finance.categories.kinds.EXPENSE')}</SelectItem>
                                    <SelectItem value="INCOME">{t('finance.categories.kinds.INCOME')}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className={formFooter}>
                        <Button variant="outline" onClick={onClose}>
                            {t('actions.cancel')}
                        </Button>
                        <Button disabled={createCategory.isPending || updateCategory.isPending} onClick={handleSave}>
                            {t('appointmentRevenue.accounts.save')}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
