import {randomBytes} from 'node:crypto';
import {expect, test} from '@fixtures/test';

const API_URL = process.env.API_URL ?? 'http://localhost:3000';

test.describe('TV call panel voice', () => {
    test('turning the voice on saves the sentence and the TV receives it', async ({
        createAuthenticatedProfessional,
        settingsPage,
        db,
    }) => {
        const owner = await createAuthenticatedProfessional({additionalRoles: ['OWNER']});

        await settingsPage.navigate();
        await settingsPage.page.getByRole('button', {name: 'Painel de chamada'}).click();
        await settingsPage.page.getByLabel('Falar o nome e o destino depois do aviso').check();
        await settingsPage.page.getByLabel('Frase falada').fill('{nome}, dirija-se à {destino}');
        await settingsPage.page.getByRole('button', {name: 'Salvar'}).click();
        await expect(settingsPage.page.getByText('Identidade visual salva.')).toBeVisible();

        await expect
            .poll(async () => db.patientCallPanel.findUnique({where: {clinicId: owner.clinicId}}))
            .toMatchObject({voiceEnabled: true, voiceTemplate: '{nome}, dirija-se à {destino}'});

        const token = randomBytes(32).toString('hex');

        await db.patientCallPanel.update({
            where: {clinicId: owner.clinicId},
            data: {publicToken: token, enabledAt: new Date()},
        });
        const display = await settingsPage.page.request.get(`${API_URL}/api/v1/patient-call/display`, {
            headers: {'x-patient-call-token': token},
        });

        expect(display.status()).toBe(200);
        expect(await display.json()).toMatchObject({
            voiceEnabled: true,
            voiceTemplate: '{nome}, dirija-se à {destino}',
        });
    });
});
