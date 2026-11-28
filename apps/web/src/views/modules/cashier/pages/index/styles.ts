import {css} from '@/styled-system/css';

export const panel = css({display: 'flex', flexDirection: 'column', gap: '5'});

export const totalsGrid = css({
    display: 'grid',
    gridTemplateColumns: {base: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))'},
    gap: '3',
});

export const totalCard = css({
    display: 'flex',
    flexDirection: 'column',
    gap: '1',
    p: '3',
    rounded: 'card',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    bg: 'bg.card',
});

export const totalLabel = css({fontSize: 'xs', color: 'text.secondary'});
export const totalValue = css({
    fontSize: 'lg',
    fontWeight: 'medium',
    color: 'text.primary',
    fontFamily: 'mono',
    fontVariantNumeric: 'tabular-nums',
});

export const headerActions = css({display: 'flex', flexWrap: 'wrap', gap: '2'});
export const declaredGrid = css({display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '3'});
export const differenceText = css({fontSize: 'xs', color: 'warning', fontFamily: 'mono'});
