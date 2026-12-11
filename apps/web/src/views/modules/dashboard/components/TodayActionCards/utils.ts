import type {TodayDashboard} from '@agenda-app/client';

export type ActionCardKey =
    | 'agenda'
    | 'evolutions'
    | 'receptionTasks'
    | 'recovery'
    | 'confirmations'
    | 'money'
    | 'activity';

const PROFESSIONAL_ORDER: ActionCardKey[] = [
    'evolutions',
    'agenda',
    'receptionTasks',
    'recovery',
    'confirmations',
    'money',
    'activity',
];
const MANAGER_ORDER: ActionCardKey[] = [
    'money',
    'confirmations',
    'recovery',
    'agenda',
    'evolutions',
    'receptionTasks',
    'activity',
];
const RECEPTION_ORDER: ActionCardKey[] = [
    'agenda',
    'receptionTasks',
    'recovery',
    'confirmations',
    'evolutions',
    'money',
    'activity',
];

const BLOCK_OF: Record<ActionCardKey, keyof Omit<TodayDashboard, 'date'>> = {
    agenda: 'agenda',
    evolutions: 'pendingEvolutions',
    receptionTasks: 'receptionTasks',
    recovery: 'recovery',
    confirmations: 'money',
    money: 'money',
    activity: 'activity',
};

function available(dashboard: TodayDashboard, key: ActionCardKey): boolean {
    return dashboard[BLOCK_OF[key]] !== null;
}

/**
 * Ordem dos cards por papel: o gestor vê primeiro dinheiro e confirmações, o profissional as
 * evoluções pendentes e a recepção a agenda e as pendências. Cards sem bloco na resposta somem.
 */
export function orderActionCards(dashboard: TodayDashboard, roles: readonly string[]): ActionCardKey[] {
    let order = RECEPTION_ORDER;

    if (roles.includes('OWNER') || roles.includes('ADMIN')) {
        order = MANAGER_ORDER;
    } else if (roles.includes('PROFESSIONAL')) {
        order = PROFESSIONAL_ORDER;
    }

    return order.filter((key) => available(dashboard, key));
}

/** Soma dias a uma data local `YYYY-MM-DD`. */
export function addDays(date: string, days: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const result = new Date(Date.UTC(year, month - 1, day + days));

    return result.toISOString().slice(0, 10);
}
