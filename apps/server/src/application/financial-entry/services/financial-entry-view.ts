import {Injectable} from '@nestjs/common';
import {FinancialCategoryDto, FinancialEntryDto} from '@application/financial-entry/dtos';
import type {Actor} from '@domain/@shared/actor';
import {PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import type {ClinicId} from '@domain/clinic/entities';
import {FinancialAccountRepository} from '@domain/financial-account/financial-account.repository';
import {
    type FinancialCategory,
    FinancialCategoryExceptions,
    type FinancialCategoryId,
    type FinancialCategoryKind,
    type FinancialEntry,
    FinancialEntryExceptions,
    type FinancialEntryId,
} from '@domain/financial-entry/entities';
import {FinancialCategoryRepository} from '@domain/financial-entry/financial-category.repository';
import {FinancialEntryRepository} from '@domain/financial-entry/financial-entry.repository';

/** Carrega lançamentos e categorias da clínica e monta as visões com nomes. */
@Injectable()
export class FinancialEntryView {
    constructor(
        private readonly financialEntryRepository: FinancialEntryRepository,
        private readonly financialCategoryRepository: FinancialCategoryRepository,
        private readonly financialAccountRepository: FinancialAccountRepository
    ) {}

    async load(actor: Actor, id: FinancialEntryId): Promise<FinancialEntry> {
        const entry = await this.financialEntryRepository.findById(id);

        // Lançamento de outra clínica responde como inexistente.
        if (entry === null || !entry.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException(FinancialEntryExceptions.not_found, id.toString());
        }

        return entry;
    }

    async category(actor: Actor, id: FinancialCategoryId, kind?: FinancialCategoryKind): Promise<FinancialCategory> {
        const category = await this.financialCategoryRepository.findById(id);

        if (category === null || !category.clinicId.equals(actor.clinicId)) {
            throw new ResourceNotFoundException(FinancialCategoryExceptions.not_found, id.toString());
        }

        if (kind !== undefined && category.kind !== kind) {
            throw new PreconditionException(FinancialCategoryExceptions.wrong_kind);
        }

        return category;
    }

    async toDtos(clinicId: ClinicId, entries: FinancialEntry[]): Promise<FinancialEntryDto[]> {
        const [categories, accounts] = await Promise.all([
            this.financialCategoryRepository.findByClinicId(clinicId),
            this.financialAccountRepository.findByClinicId(clinicId),
        ]);
        const names = {
            categories: new Map(categories.map((category) => [category.id.toString(), category.name])),
            accounts: new Map(accounts.map((account) => [account.id.toString(), account.name])),
        };

        return entries.map((entry) => new FinancialEntryDto(entry, names));
    }

    async toDto(entry: FinancialEntry): Promise<FinancialEntryDto> {
        const [dto] = await this.toDtos(entry.clinicId, [entry]);

        return dto;
    }

    categoryDto(category: FinancialCategory): FinancialCategoryDto {
        return new FinancialCategoryDto(category);
    }
}
