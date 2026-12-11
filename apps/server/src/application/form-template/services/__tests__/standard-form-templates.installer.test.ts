import {mock} from 'jest-mock-extended';
import {StandardFormTemplatesInstaller} from '@application/form-template/services';
import {FormStatus, FormTemplateVersion} from '@domain/form-template-version/entities';
import type {FormTemplateVersionRepository} from '@domain/form-template-version/form-template-version.repository';
import {STANDARD_FORM_TEMPLATES} from '@domain/form-template/catalog';
import {FormTemplate} from '@domain/form-template/entities';
import type {FormTemplateRepository} from '@domain/form-template/form-template.repository';

function setup() {
    const formTemplateRepository = mock<FormTemplateRepository>();
    const formTemplateVersionRepository = mock<FormTemplateVersionRepository>();
    const installer = new StandardFormTemplatesInstaller(formTemplateRepository, formTemplateVersionRepository);

    formTemplateVersionRepository.findNextVersionNumber.mockResolvedValue(1);

    return {formTemplateRepository, formTemplateVersionRepository, installer};
}

describe('StandardFormTemplatesInstaller', () => {
    it('creates every missing standard template with a published version', async () => {
        const {formTemplateRepository, formTemplateVersionRepository, installer} = setup();

        formTemplateRepository.findByCode.mockResolvedValue(null);
        formTemplateVersionRepository.findLatestPublished.mockResolvedValue(null);

        await installer.install();

        expect(formTemplateRepository.save).toHaveBeenCalledTimes(STANDARD_FORM_TEMPLATES.length);
        expect(formTemplateVersionRepository.save).toHaveBeenCalledTimes(STANDARD_FORM_TEMPLATES.length);

        const template = formTemplateRepository.save.mock.calls[0]?.[0];
        const version = formTemplateVersionRepository.save.mock.calls[0]?.[0];

        expect(template).toMatchObject({isPublic: true, clinicId: null});
        expect(version?.status).toBe(FormStatus.PUBLISHED);
    });

    it('leaves installed templates untouched', async () => {
        const {formTemplateRepository, formTemplateVersionRepository, installer} = setup();
        const template = FormTemplate.create({code: 'escala_phq9', name: 'PHQ-9'});

        formTemplateRepository.findByCode.mockResolvedValue(template);
        formTemplateVersionRepository.findLatestPublished.mockResolvedValue(
            FormTemplateVersion.create({
                templateId: template.id,
                versionNumber: 1,
                status: FormStatus.PUBLISHED,
                definitionJson: {...STANDARD_FORM_TEMPLATES[0]!.definition, metadata: {revision: 99}},
                schemaJson: null,
                publishedAt: null,
            })
        );

        await installer.install();

        expect(formTemplateRepository.save).not.toHaveBeenCalled();
        expect(formTemplateVersionRepository.save).not.toHaveBeenCalled();
    });

    it('publishes a new version when the catalog revision is newer than the published one', async () => {
        const {formTemplateRepository, formTemplateVersionRepository, installer} = setup();
        const standard = STANDARD_FORM_TEMPLATES.find((t) => t.code === 'avaliacao_fisioterapeutica_inicial')!;
        const template = FormTemplate.create({code: standard.code, name: standard.name});

        formTemplateRepository.findByCode.mockImplementation((code) =>
            Promise.resolve(code === standard.code ? template : null)
        );
        formTemplateVersionRepository.findNextVersionNumber.mockResolvedValue(2);
        formTemplateVersionRepository.findLatestPublished.mockImplementation((templateId) =>
            Promise.resolve(
                templateId.equals(template.id)
                    ? FormTemplateVersion.create({
                          templateId: template.id,
                          versionNumber: 1,
                          status: FormStatus.PUBLISHED,
                          // Versão antiga do seed, sem metadado de revisão.
                          definitionJson: {...standard.definition, metadata: undefined},
                          schemaJson: null,
                          publishedAt: null,
                      })
                    : null
            )
        );

        await installer.install();

        const published = formTemplateVersionRepository.save.mock.calls
            .map(([version]) => version)
            .find((version) => version.templateId.equals(template.id));

        expect(standard.revision).toBeGreaterThan(1);
        expect(published).toMatchObject({versionNumber: 2, status: FormStatus.PUBLISHED});
        expect(published?.definitionJson.metadata).toEqual({revision: standard.revision});
    });

    it('does not stop the server when the database is unavailable', async () => {
        const {formTemplateRepository, installer} = setup();

        formTemplateRepository.findByCode.mockRejectedValue(new Error('no database'));

        await expect(installer.onApplicationBootstrap()).resolves.toBeUndefined();
    });
});
