import {uuidv7} from 'uuidv7';
import {expect, test} from '@fixtures/test';
import {createTestAppointment} from '@lib/factories';

test('shows the group as one calendar block with each patient and their own status', async ({
    createAuthenticatedProfessional,
    createPatient,
    db,
    page,
    appointmentListPage,
}) => {
    const {clinicId, clinicMemberId: memberId} = await createAuthenticatedProfessional({additionalRoles: ['OWNER']});
    const procedure = await db.procedure.create({
        data: {
            id: uuidv7(),
            clinicId,
            name: 'Pilates',
            durationMinutes: 45,
            maxConcurrentPatients: 5,
            color: 'GREEN',
            priceInCents: 8000,
            modality: 'IN_PERSON',
        },
    });
    const startAt = new Date(await page.evaluate(() => {
        const today = new Date();

        today.setHours(9, 0, 0, 0);

        return today.toISOString();
    }));
    const ana = await createPatient({clinicId, name: 'Ana Pilates'});
    const bruno = await createPatient({clinicId, name: 'Bruno Pilates'});

    await createTestAppointment({
        clinicId,
        memberId,
        patientId: ana.id,
        startAt,
        procedure,
        type: 'PROCEDURE',
        status: 'CONFIRMED',
    });
    await createTestAppointment({
        clinicId,
        memberId,
        patientId: bruno.id,
        startAt,
        procedure,
        type: 'PROCEDURE',
    });

    await appointmentListPage.navigate();
    await appointmentListPage.dayViewButton.click();

    const label = 'Pilates (2/5)';
    const group = appointmentListPage.groupBlock(label);

    await expect(group).toHaveCount(1);
    await expect(group).toBeVisible();
    await expect(appointmentListPage.apptBlock(ana.name)).toHaveCount(0);
    await expect(appointmentListPage.apptBlock(bruno.name)).toHaveCount(0);
    await group.click();

    const patients = appointmentListPage.groupPatients(label);

    await expect(patients.getByRole('button', {name: /Ana Pilates/})).toContainText('Confirmado');
    await expect(patients.getByRole('button', {name: /Bruno Pilates/})).toContainText('Agendado');
});
