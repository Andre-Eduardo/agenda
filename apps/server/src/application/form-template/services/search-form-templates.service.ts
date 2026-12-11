import {Injectable} from '@nestjs/common';
import {z} from 'zod';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {PaginatedDto} from '@application/@shared/dto';
import {searchFormTemplatesSchema, FormTemplateDto} from '@application/form-template/dtos';
import {Actor} from '@domain/@shared/actor';
import {PaginatedList} from '@domain/@shared/repository';
import type {FormTemplate} from '@domain/form-template/entities';
import {FormTemplateRepository} from '@domain/form-template/form-template.repository';

export type SearchFormTemplatesPayload = z.infer<typeof searchFormTemplatesSchema>;

@Injectable()
export class SearchFormTemplatesService implements ApplicationService<
    SearchFormTemplatesPayload,
    PaginatedDto<FormTemplateDto>
> {
    constructor(private readonly formTemplateRepository: FormTemplateRepository) {}

    async execute({actor, payload}: Command<SearchFormTemplatesPayload>): Promise<PaginatedDto<FormTemplateDto>> {
        const filter = this.buildFilter(payload, actor);
        const result: PaginatedList<FormTemplate> = await this.formTemplateRepository.search(
            {limit: payload.limit, sort: payload.sort},
            filter
        );

        return {
            data: result.data.map((t) => new FormTemplateDto(t)),
            totalCount: result.totalCount,
        };
    }

    /**
     * Resolve scope to a repository filter:
     *  - public → only system templates (clinicId=null, isPublic=true)
     *  - mine   → only the actor's clinic
     *  - all    → system templates plus the actor's clinic templates (never
     *             other clinics' templates)
     */
    private buildFilter(
        payload: SearchFormTemplatesPayload,
        actor: Actor
    ): Parameters<FormTemplateRepository['search']>[1] {
        const filter: Parameters<FormTemplateRepository['search']>[1] = {
            specialtyLabel: payload.specialty,
        };

        if (payload.scope === 'public') {
            filter.isPublic = true;
            filter.clinicId = null;
        } else if (payload.scope === 'mine') {
            filter.clinicId = actor.clinicId;
        } else if (actor.clinicId === null) {
            filter.isPublic = true;
            filter.clinicId = null;
        } else {
            filter.visibleToClinicId = actor.clinicId;
        }

        return filter;
    }
}
