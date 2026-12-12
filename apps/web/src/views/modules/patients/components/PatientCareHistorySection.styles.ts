import {css} from '@/styled-system/css';

export const wrap = css({display: 'flex', flexDirection: 'column', gap: '4'});

export const groupsGrid = css({
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
    gap: '[10px]',
});

export const groupCard = css({
    display: 'flex',
    flexDirection: 'column',
    gap: '1',
    cursor: 'pointer',
    rounded: '[10px]',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: 'border',
    bg: 'bg.card',
    px: '[14px]',
    py: '3',
    textAlign: 'left',
    transitionProperty: 'color, background-color, border-color',
    transitionDuration: 'fast',
    _hover: {borderColor: 'border.hover', bg: 'bg.surface'},
});

export const groupCardSelected = css({borderColor: 'primary', bg: 'primary.surface', _hover: {bg: 'primary.surface'}});

export const groupName = css({fontSize: 'sm', fontWeight: 'medium', color: 'text.primary'});
export const groupProfession = css({fontSize: 'xs', color: 'text.secondary'});
export const groupMeta = css({fontSize: 'xs', color: 'text.tertiary', fontVariantNumeric: 'tabular-nums'});
export const groupMissed = css({color: 'warning'});

export const list = css({display: 'flex', flexDirection: 'column'});

export const row = css({
    display: 'grid',
    gridTemplateColumns: '104px 1fr auto',
    alignItems: 'center',
    gap: '[14px]',
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: 'border',
    py: '3',
    _first: {pt: '0'},
    _last: {borderBottomWidth: '0', pb: '0'},
});

export const rowDate = css({
    fontSize: 'sm',
    fontWeight: 'medium',
    color: 'text.primary',
    fontVariantNumeric: 'tabular-nums',
});
export const rowTime = css({
    fontFamily: 'mono',
    fontSize: 'xs',
    color: 'text.tertiary',
    fontVariantNumeric: 'tabular-nums',
});
export const rowWho = css({fontSize: 'sm', color: 'text.primary'});
export const rowWhat = css({
    mt: '[2px]',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '[6px]',
    fontSize: 'xs',
    color: 'text.secondary',
});
export const rowRight = css({display: 'flex', alignItems: 'center', gap: '2'});
export const recordHint = css({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '1',
    fontSize: 'xs',
    color: 'text.tertiary',
});
export const icon12 = css({w: '3', h: '3'});
export const footer = css({
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: 'xs',
    color: 'text.tertiary',
});
export const skeletonRow = css({h: '12', w: 'full'});
