import {expect, type Locator, type Page} from '@playwright/test';
import {BasePage} from '@pages/base-page';

export class TeamListPage extends BasePage {
    readonly title: Locator;
    readonly createUserButton: Locator;
    readonly linkUserButton: Locator;
    readonly memberDialog: Locator;

    constructor(page: Page) {
        super(page);
        this.title = page.getByRole('heading', {name: /^equipe$/i});
        this.createUserButton = page.getByRole('button', {name: 'Criar usuário', exact: true});
        this.linkUserButton = page.getByRole('button', {name: 'Vincular usuário', exact: true});
        this.memberDialog = page.getByRole('dialog');
    }

    async navigate() {
        await this.page.goto('/team');
    }

    async verifyPageLoaded() {
        await expect(this.page).toHaveURL(/\/team$/);
        await expect(this.title).toBeVisible();
    }

    row(memberDisplayName: string): Locator {
        return this.page.getByRole('row', {name: new RegExp(this.escapeRegExp(memberDisplayName))});
    }

    async openMember(memberDisplayName: string) {
        await this.row(memberDisplayName)
            .getByRole('link', {name: /ver detalhes do membro/i})
            .click();
    }
}
