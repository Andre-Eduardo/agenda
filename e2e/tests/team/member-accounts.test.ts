import {randomBytes} from 'node:crypto';
import {expect, test} from '@fixtures/test';

test.describe('Team — member accounts', () => {
    test.beforeEach(async ({createAuthenticatedProfessional, teamListPage}) => {
        await createAuthenticatedProfessional({additionalRoles: ['OWNER']});
        await teamListPage.navigate();
        await teamListPage.verifyPageLoaded();
    });

    test('creates an account and offers a first-access link', async ({teamListPage}) => {
        const suffix = randomBytes(4).toString('hex');
        const name = 'Maria Silva';
        const dialog = teamListPage.memberDialog;

        await teamListPage.createUserButton.click();
        await dialog.getByLabel('Nome completo').fill(name);
        await dialog.getByLabel('Nome de usuário').fill(`maria_${suffix}`);
        await dialog.getByLabel('E-mail').fill(`maria_${suffix}@example.com`);

        await dialog.getByRole('button', {name: 'Profissional', exact: true}).click();
        await dialog.getByRole('button', {name: 'Gerar acesso'}).click();
        await expect(dialog.getByRole('alert')).toHaveText('O limite de vagas do plano foi atingido.');

        await dialog.getByRole('button', {name: 'Profissional', exact: true}).click();
        await dialog.getByRole('button', {name: 'Secretaria', exact: true}).click();
        await dialog.getByRole('button', {name: 'Gerar acesso'}).click();
        await expect(dialog.getByLabel('Link de primeiro acesso')).toHaveValue(/\/auth\/reset-password\?token=/);
        await dialog.getByRole('button', {name: 'Concluir'}).click();

        await expect(teamListPage.row(name)).toBeVisible();
    });

    test('links a user who already has an Agenda account', async ({createUser, teamListPage}) => {
        const name = 'João Silva';
        const email = `joao_${randomBytes(4).toString('hex')}@example.com`;
        const dialog = teamListPage.memberDialog;

        await createUser({name, email});
        await teamListPage.linkUserButton.click();
        await dialog.getByLabel('E-mail').fill(email);
        await dialog.getByRole('button', {name: 'Visualizador(a)', exact: true}).click();
        await dialog.getByRole('button', {name: 'Vincular usuário', exact: true}).click();

        await expect(dialog).toBeHidden();
        await expect(teamListPage.row(name)).toBeVisible();
    });
});
