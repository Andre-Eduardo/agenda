import {Injectable} from '@nestjs/common';
import type {ClinicId} from '@domain/clinic/entities';
import {
    DEFAULT_FINANCIAL_CATEGORIES,
    FinancialCategory,
    type FinancialCategoryKind,
} from '@domain/financial-entry/entities';
import {FinancialCategoryRepository} from '@domain/financial-entry/financial-category.repository';

/** Categorias da clínica, criando as padrão na primeira vez que são pedidas. */
@Injectable()
export class FinancialCategoryCatalog {
    constructor(private readonly financialCategoryRepository: FinancialCategoryRepository) {}

    async list(clinicId: ClinicId): Promise<FinancialCategory[]> {
        const existing = await this.financialCategoryRepository.findByClinicId(clinicId);
        // Na primeira vez, todas as padrão; depois, só as de sistema que faltarem (as outras o usuário pode ter renomeado).
        const missing = DEFAULT_FINANCIAL_CATEGORIES.filter(
            (preset) =>
                (existing.length === 0 || preset.isSystem) &&
                !existing.some(
                    (category) =>
                        category.kind === preset.kind && category.name.toLowerCase() === preset.name.toLowerCase()
                )
        );

        if (missing.length === 0) return existing;

        const created = missing.map((preset) => FinancialCategory.create({clinicId, ...preset}));

        for (const category of created) {
            await this.financialCategoryRepository.save(category);
        }

        return [...existing, ...created];
    }

    /** Categoria de sistema usada nos lançamentos automáticos (pacote, assinatura, repasse, convênio). */
    async system(clinicId: ClinicId, kind: FinancialCategoryKind, name: string): Promise<FinancialCategory> {
        const found = await this.financialCategoryRepository.findByName(clinicId, kind, name);

        if (found !== null) return found;

        const category = FinancialCategory.create({clinicId, name, kind, isSystem: true});

        await this.financialCategoryRepository.save(category);

        return category;
    }
}
