import {Injectable, Logger, type OnApplicationBootstrap} from '@nestjs/common';
import {FormStatus, FormTemplateVersion} from '@domain/form-template-version/entities';
import {FormTemplateVersionRepository} from '@domain/form-template-version/form-template-version.repository';
import {STANDARD_FORM_TEMPLATES, type StandardFormTemplate} from '@domain/form-template/catalog';
import {FormTemplate} from '@domain/form-template/entities';
import {FormTemplateRepository} from '@domain/form-template/form-template.repository';
import type {FormDefinitionJson} from '@domain/form-template/types';

/**
 * Garante que as escalas padronizadas (EVA, MRC, PHQ-9, GAD-7...) existam como templates globais,
 * para que o profissional possa aplicá-las sem configuração prévia (F16). Idempotente: só cria o
 * que falta e nunca altera uma versão já publicada; quando o catálogo sobe a revisão de um modelo
 * (F20), publica uma versão nova.
 */
@Injectable()
export class StandardFormTemplatesInstaller implements OnApplicationBootstrap {
    private readonly logger = new Logger(StandardFormTemplatesInstaller.name);

    constructor(
        private readonly formTemplateRepository: FormTemplateRepository,
        private readonly formTemplateVersionRepository: FormTemplateVersionRepository
    ) {}

    async onApplicationBootstrap(): Promise<void> {
        try {
            await this.install();
        } catch (error) {
            // Não impede o servidor de subir (ex.: geração do OpenAPI sem banco).
            this.logger.warn(`Standard form templates not installed: ${String(error)}`);
        }
    }

    async install(): Promise<void> {
        for (const standard of STANDARD_FORM_TEMPLATES) {
            await this.installTemplate(standard);
        }
    }

    private async installTemplate(standard: StandardFormTemplate): Promise<void> {
        let template = await this.formTemplateRepository.findByCode(standard.code);

        if (template === null) {
            template = FormTemplate.create({
                code: standard.code,
                name: standard.name,
                description: standard.description,
                specialtyGroup: standard.specialtyGroup,
                specialtyLabel: standard.specialtyLabel,
                isPublic: true,
                clinicId: null,
                createdByMemberId: null,
            });

            await this.formTemplateRepository.save(template);
        }

        const existing = await this.formTemplateVersionRepository.findLatestPublished(template.id);

        if (existing !== null && publishedRevision(existing.definitionJson) >= standard.revision) return;

        const version = FormTemplateVersion.create({
            templateId: template.id,
            versionNumber: await this.formTemplateVersionRepository.findNextVersionNumber(template.id),
            status: FormStatus.DRAFT,
            definitionJson: standard.definition,
            schemaJson: null,
            publishedAt: null,
        });

        version.publish();

        await this.formTemplateVersionRepository.save(version);
    }
}

/** Revisão do catálogo gravada na versão publicada; versões antigas, sem metadado, contam como 1. */
function publishedRevision(definition: FormDefinitionJson): number {
    const revision = definition.metadata?.revision;

    return typeof revision === 'number' ? revision : 1;
}
