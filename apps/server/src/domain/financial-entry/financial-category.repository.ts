import type {ClinicId} from '@domain/clinic/entities';
import type {FinancialCategory, FinancialCategoryId, FinancialCategoryKind} from '@domain/financial-entry/entities';

export interface FinancialCategoryRepository {
    findById(id: FinancialCategoryId): Promise<FinancialCategory | null>;
    findByClinicId(clinicId: ClinicId): Promise<FinancialCategory[]>;
    findByName(clinicId: ClinicId, kind: FinancialCategoryKind, name: string): Promise<FinancialCategory | null>;
    save(category: FinancialCategory): Promise<void>;
}

export abstract class FinancialCategoryRepository {}
