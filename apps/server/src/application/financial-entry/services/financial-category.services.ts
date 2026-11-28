import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {
    CreateFinancialCategoryDto,
    FinancialCategoryDto,
    UpdateFinancialCategoryDto,
} from '@application/financial-entry/dtos';
import {FinancialEntryView} from '@application/financial-entry/services/financial-entry-view';
import {PreconditionException} from '@domain/@shared/exceptions';
import {
    FinancialCategory,
    FinancialCategoryExceptions,
    type FinancialCategoryId,
} from '@domain/financial-entry/entities';
import {FinancialCategoryRepository} from '@domain/financial-entry/financial-category.repository';
import {FinancialCategoryCatalog} from '@domain/financial-entry/services';

@Injectable()
export class ListFinancialCategoriesService implements ApplicationService<void, FinancialCategoryDto[]> {
    constructor(private readonly financialCategoryCatalog: FinancialCategoryCatalog) {}

    async execute({actor}: Command<void>): Promise<FinancialCategoryDto[]> {
        const categories = await this.financialCategoryCatalog.list(actor.clinicId);

        return categories
            .toSorted((first, second) => first.kind.localeCompare(second.kind) || first.name.localeCompare(second.name))
            .map((category) => new FinancialCategoryDto(category));
    }
}

@Injectable()
export class CreateFinancialCategoryService implements ApplicationService<
    CreateFinancialCategoryDto,
    FinancialCategoryDto
> {
    constructor(private readonly financialCategoryRepository: FinancialCategoryRepository) {}

    async execute({actor, payload}: Command<CreateFinancialCategoryDto>): Promise<FinancialCategoryDto> {
        if ((await this.financialCategoryRepository.findByName(actor.clinicId, payload.kind, payload.name)) !== null) {
            throw new PreconditionException(FinancialCategoryExceptions.already_exists);
        }

        const category = FinancialCategory.create({clinicId: actor.clinicId, name: payload.name, kind: payload.kind});

        await this.financialCategoryRepository.save(category);

        return new FinancialCategoryDto(category);
    }
}

@Injectable()
export class UpdateFinancialCategoryService implements ApplicationService<
    UpdateFinancialCategoryDto & {id: FinancialCategoryId},
    FinancialCategoryDto
> {
    constructor(
        private readonly financialCategoryRepository: FinancialCategoryRepository,
        private readonly financialEntryView: FinancialEntryView
    ) {}

    async execute({
        actor,
        payload,
    }: Command<UpdateFinancialCategoryDto & {id: FinancialCategoryId}>): Promise<FinancialCategoryDto> {
        const category = await this.financialEntryView.category(actor, payload.id);
        const sameName = await this.financialCategoryRepository.findByName(actor.clinicId, category.kind, payload.name);

        if (sameName !== null && !sameName.id.equals(category.id)) {
            throw new PreconditionException(FinancialCategoryExceptions.already_exists);
        }

        category.change({name: payload.name, active: payload.active});
        await this.financialCategoryRepository.save(category);

        return new FinancialCategoryDto(category);
    }
}
