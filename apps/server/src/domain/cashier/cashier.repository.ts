import type {PaginatedList} from '@domain/@shared/repository';
import type {CashierId, Cashier, CashierStatus} from '@domain/cashier/entities';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {AccountMovement} from '@domain/financial-entry/entities';

export type CashierListFilter = {
    clinicId: ClinicId;
    operatorMemberId?: ClinicMemberId;
    status?: CashierStatus;
    /** Dia do caixa, inclusive (YYYY-MM-DD). */
    from?: string;
    to?: string;
};

export interface CashierRepository {
    findById(id: CashierId): Promise<Cashier | null>;
    findOpenByOperator(clinicId: ClinicId, operatorMemberId: ClinicMemberId): Promise<Cashier | null>;
    list(filter: CashierListFilter, page: number, pageSize: number): Promise<PaginatedList<Cashier>>;
    /** Movimentos feitos no turno (dinheiro, Pix, cartão, troco, reforço, sangria), do mais antigo ao mais novo. */
    movements(id: CashierId): Promise<AccountMovement[]>;
    save(cashier: Cashier): Promise<void>;
}

export abstract class CashierRepository {}
