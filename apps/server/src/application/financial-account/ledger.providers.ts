import {CashierGate} from '@domain/cashier/services';
import {
    AppointmentLedger,
    FinancialCategoryCatalog,
    FinancialLedger,
    OriginEntries,
} from '@domain/financial-entry/services';

/** Domain services that move money; every module that receives, pays or refunds provides them. */
export const LEDGER_PROVIDERS = [
    CashierGate,
    FinancialLedger,
    AppointmentLedger,
    FinancialCategoryCatalog,
    OriginEntries,
];
