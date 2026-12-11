import {expect, test} from '@fixtures/test';

test.describe('Structured physiotherapy', () => {
    let clinicId: string;

    test.beforeEach(async ({createAuthenticatedProfessional}) => {
        const professional = await createAuthenticatedProfessional();

        clinicId = professional.clinicId;
    });

    test('should mark pain regions on the body map and show them in the completed form', async ({
        createPatient,
        patientFormsPage,
    }) => {
        const patient = await createPatient({clinicId});
        const page = patientFormsPage.page;

        await patientFormsPage.navigate(patient.id);
        await patientFormsPage.apply(/reavaliação fisioterapêutica/i);

        await page.getByLabel(/intensidade da dor agora/i).fill('6');

        const front = page.getByRole('group', {name: /mapa corporal: frente/i});
        const back = page.getByRole('group', {name: /mapa corporal: costas/i});

        await front.getByRole('button', {name: /^joelho direito/i}).click();
        await back.getByRole('button', {name: /^coluna lombar/i}).click();
        await page.getByLabel('Intensidade em Joelho direito').fill('8');
        await page.getByLabel('Tipo de dor em Joelho direito').selectOption({label: 'Pontada'});

        await expect(front.getByRole('button', {name: /joelho direito, dor 8 de 10/i})).toHaveAttribute(
            'aria-pressed',
            'true'
        );

        await patientFormsPage.complete();

        await expect(page.getByText('Joelho direito: 8/10 — Pontada')).toBeVisible();
        await expect(page.getByText('Coluna lombar: 5/10')).toBeVisible();
    });
});
