import {useState} from 'react';
import {useGetCashFlow, type GetCashFlowGroupBy} from '@agenda-app/client';
import {useTranslation} from 'react-i18next';
import {Input} from '@/components/ui/componentes/input';
import {Label} from '@/components/ui/componentes/label';
import {SegmentedControl, SegmentedControlItem} from '@/components/ui/componentes/segmented-control';
import {Skeleton} from '@/components/ui/componentes/skeleton';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/componentes/table';
import {formatBRL} from '@/lib/utils';
import {statCard, statGrid, statLabel, statSub, statValue} from '../pages/index/styles';
import {amountIn, amountOut, skeletonBlock, statementFilters} from './AccountsTab.styles';
import {endOfDay, startOfDay, toDateInput} from './finance-shared';
import {emptyText, formField, section, sectionSub, sectionTitle, wrap} from './PlansTab.styles';

function isGroupBy(value: string): value is GetCashFlowGroupBy {
    return value === 'day' || value === 'month';
}

export function CashFlowTab() {
    const {t} = useTranslation();
    const today = new Date();
    const [from, setFrom] = useState(toDateInput(new Date(today.getFullYear(), today.getMonth(), 1)));
    const [to, setTo] = useState(toDateInput(new Date(today.getFullYear(), today.getMonth() + 3, 0)));
    const [groupBy, setGroupBy] = useState<GetCashFlowGroupBy>('month');
    const validRange = from !== '' && to !== '' && from <= to;
    const flow = useGetCashFlow(
        {from: validRange ? startOfDay(from) : '', to: validRange ? endOfDay(to) : '', groupBy},
        {query: {enabled: validRange}}
    );

    return (
        <div className={wrap}>
            <div className={section}>
                <div>
                    <div className={sectionTitle}>{t('finance.cashFlow.title')}</div>
                    <div className={sectionSub}>{t('finance.cashFlow.subtitle')}</div>
                </div>
                <div className={statementFilters}>
                    <div className={formField}>
                        <Label htmlFor="cash-flow-from">{t('appointmentRevenue.accounts.fromDate')}</Label>
                        <Input
                            id="cash-flow-from"
                            type="date"
                            value={from}
                            onChange={(event) => setFrom(event.target.value)}
                        />
                    </div>
                    <div className={formField}>
                        <Label htmlFor="cash-flow-to">{t('appointmentRevenue.accounts.toDate')}</Label>
                        <Input
                            id="cash-flow-to"
                            type="date"
                            value={to}
                            onChange={(event) => setTo(event.target.value)}
                        />
                    </div>
                </div>
                <SegmentedControl value={groupBy} onValueChange={(value) => isGroupBy(value) && setGroupBy(value)}>
                    <SegmentedControlItem value="month">{t('finance.cashFlow.byMonth')}</SegmentedControlItem>
                    <SegmentedControlItem value="day">{t('finance.cashFlow.byDay')}</SegmentedControlItem>
                </SegmentedControl>

                {flow.isPending && validRange && <Skeleton className={skeletonBlock} />}
                {flow.data && (
                    <>
                        <div className={statGrid}>
                            <div className={statCard}>
                                <span className={statLabel}>{t('finance.cashFlow.opening')}</span>
                                <span className={statValue}>{formatBRL(flow.data.openingBalanceBrl)}</span>
                            </div>
                            <div className={statCard}>
                                <span className={statLabel}>{t('finance.cashFlow.realized')}</span>
                                <span className={statValue}>
                                    {formatBRL(flow.data.totalRealizedInBrl - flow.data.totalRealizedOutBrl)}
                                </span>
                                <span className={statSub}>
                                    +{formatBRL(flow.data.totalRealizedInBrl)} / −
                                    {formatBRL(flow.data.totalRealizedOutBrl)}
                                </span>
                            </div>
                            <div className={statCard}>
                                <span className={statLabel}>{t('finance.cashFlow.forecast')}</span>
                                <span className={statValue}>
                                    {formatBRL(flow.data.totalForecastInBrl - flow.data.totalForecastOutBrl)}
                                </span>
                                <span className={statSub}>
                                    +{formatBRL(flow.data.totalForecastInBrl)} / −
                                    {formatBRL(flow.data.totalForecastOutBrl)}
                                </span>
                            </div>
                            <div className={statCard}>
                                <span className={statLabel}>{t('finance.cashFlow.overdue')}</span>
                                <span className={statValue}>
                                    {formatBRL(flow.data.overdueInBrl - flow.data.overdueOutBrl)}
                                </span>
                                <span className={statSub}>
                                    +{formatBRL(flow.data.overdueInBrl)} / −{formatBRL(flow.data.overdueOutBrl)}
                                </span>
                            </div>
                        </div>

                        {flow.data.buckets.length === 0 ? (
                            <p className={emptyText}>{t('finance.cashFlow.empty')}</p>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>{t('finance.cashFlow.period')}</TableHead>
                                        <TableHead>{t('finance.cashFlow.in')}</TableHead>
                                        <TableHead>{t('finance.cashFlow.out')}</TableHead>
                                        <TableHead>{t('finance.cashFlow.forecastIn')}</TableHead>
                                        <TableHead>{t('finance.cashFlow.forecastOut')}</TableHead>
                                        <TableHead>{t('finance.cashFlow.cards')}</TableHead>
                                        <TableHead>{t('finance.cashFlow.balance')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {flow.data.buckets.map((bucket) => (
                                        <TableRow key={bucket.period}>
                                            <TableCell>{bucket.period}</TableCell>
                                            <TableCell className={amountIn}>
                                                {formatBRL(bucket.realizedInBrl)}
                                            </TableCell>
                                            <TableCell className={amountOut}>
                                                {formatBRL(bucket.realizedOutBrl)}
                                            </TableCell>
                                            <TableCell className={amountIn}>
                                                {formatBRL(bucket.forecastInBrl)}
                                            </TableCell>
                                            <TableCell className={amountOut}>
                                                {formatBRL(bucket.forecastOutBrl)}
                                            </TableCell>
                                            <TableCell className={amountOut}>
                                                {formatBRL(bucket.cardToReceiveBrl)}
                                            </TableCell>
                                            <TableCell className={amountOut}>{formatBRL(bucket.balanceBrl)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
