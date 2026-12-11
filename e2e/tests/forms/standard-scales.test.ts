import {expect, test} from '@fixtures/test';

test.describe('Standard scales', () => {
    let clinicId: string;

    test.beforeEach(async ({createAuthenticatedProfessional}) => {
        const professional = await createAuthenticatedProfessional();

        clinicId = professional.clinicId;
    });

    test('should apply the PHQ-9, show the band and chart the score', async ({createPatient, patientFormsPage}) => {
        const patient = await createPatient({clinicId});

        await patientFormsPage.navigate(patient.id);
        await patientFormsPage.apply(/PHQ-9/);
        await patientFormsPage.answerAllItems(/^vários dias$/i);
        await patientFormsPage.complete();

        await expect(patientFormsPage.result).toContainText('9');
        await expect(patientFormsPage.result).toContainText('Leve');
        await expect(patientFormsPage.page.getByRole('alert').filter({hasText: /risco de suicídio/i})).toBeVisible();

        await patientFormsPage.navigate(patient.id);
        await expect(patientFormsPage.chart).toBeVisible();
    });
});
