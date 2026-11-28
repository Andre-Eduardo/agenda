import type {PaginatedList} from '@domain/@shared/repository';
import type {AppointmentPaymentId} from '@domain/appointment-payment/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialAccountId} from '@domain/financial-account/entities';
import type {
    AccountMovement,
    AccountMovementCategory,
    FinancialCategoryId,
    FinancialEntry,
    FinancialEntryDirection,
    FinancialEntryId,
    FinancialEntryOriginType,
} from '@domain/financial-entry/entities';

export type AccountStatementFilter = {
    clinicId: ClinicId;
    accountId: FinancialAccountId;
    from?: Date | null;
    to?: Date | null;
};

export type FinancialEntryFilter = {
    clinicId: ClinicId;
    direction?: FinancialEntryDirection;
    originTypes?: FinancialEntryOriginType[];
    categoryId?: FinancialCategoryId;
    /** Vencimento (ou competência, sem vencimento) a partir de. */
    from?: Date;
    to?: Date;
    /** Só os que ainda têm valor em aberto (nem quitados nem cancelados). */
    openOnly?: boolean;
    includeCanceled?: boolean;
    search?: string;
};

export type MovementFilter = {
    clinicId: ClinicId;
    from: Date;
    to: Date;
};

export interface FinancialEntryRepository {
    findById(id: FinancialEntryId): Promise<FinancialEntry | null>;
    findByAppointmentPaymentId(appointmentPaymentId: AppointmentPaymentId): Promise<FinancialEntry | null>;
    findByOrigin(originType: FinancialEntryOriginType, originId: string): Promise<FinancialEntry[]>;
    /** Lançamentos por vencimento (ou competência), mais antigos primeiro. */
    search(filter: FinancialEntryFilter, page: number, pageSize: number): Promise<PaginatedList<FinancialEntry>>;
    /** Saves the entry and appends its new movements. Movements already stored are never touched. */
    save(entry: FinancialEntry): Promise<void>;
    /** Grava movimentos sem lançamento (taxa do cartão, transferências). */
    saveMovements(movements: AccountMovement[]): Promise<void>;
    /** Extrato de uma conta, mais recente primeiro. */
    listMovements(
        filter: AccountStatementFilter,
        page: number,
        pageSize: number
    ): Promise<{data: AccountMovement[]; total: number}>;
    /** Todos os movimentos da clínica no período, do mais antigo ao mais novo. */
    movementsBetween(filter: MovementFilter): Promise<AccountMovement[]>;
    findMovementsByIds(ids: string[]): Promise<AccountMovement[]>;
    /** Soma com sinal dos movimentos antes da data, só das categorias informadas. */
    signedTotalBefore(clinicId: ClinicId, before: Date, categories: AccountMovementCategory[]): Promise<number>;
}

export abstract class FinancialEntryRepository {}
