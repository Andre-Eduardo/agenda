import {expect, type Locator, type Page} from '@playwright/test';
import {BasePage} from '@pages/base-page';

/** Formulários e escalas do paciente (F16): lista, aplicação, preenchimento e gráfico. */
export class PatientFormsPage extends BasePage {
    readonly title: Locator;
    readonly applyButton: Locator;
    readonly completeButton: Locator;
    readonly result: Locator;
    readonly chart: Locator;

    constructor(page: Page) {
        super(page);
        this.title = page.getByRole('heading', {name: /formulários e escalas/i});
        this.applyButton = page.getByRole('button', {name: /aplicar formulário/i}).first();
        this.completeButton = page.getByRole('button', {name: /^concluir$/i});
        this.result = page.getByLabel('Resultado');
        this.chart = page.getByRole('img', {name: /evolução de/i});
    }

    async navigate(patientId: string) {
        await this.page.goto(`/patients/${patientId}/forms`);
        await this.verifyPageLoaded();
    }

    async verifyPageLoaded() {
        await expect(this.title).toBeVisible();
    }

    async apply(templateName: RegExp) {
        await this.applyButton.click();
        await this.page.getByRole('dialog').getByRole('button', {name: templateName}).click();
        await expect(this.completeButton).toBeVisible();
    }

    /** Marca a mesma opção em todos os itens de uma escala de frequência (PHQ-9, GAD-7). */
    async answerAllItems(option: RegExp) {
        const groups = this.page.getByRole('radiogroup');
        const count = await groups.count();

        for (let index = 0; index < count; index++) {
            await groups.nth(index).getByRole('radio', {name: option}).check();
        }
    }

    async complete() {
        await this.completeButton.click();
        await expect(this.result).toBeVisible();
    }
}
