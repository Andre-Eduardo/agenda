import {expect, test} from '@fixtures/test';
import {createTestAppointment} from '@lib/factories';

const DAY_MS = 86_400_000;

test.describe('Waitlist', () => {
    test('a waiting patient is offered a cancelled slot and booked into it', async ({
        page,
        createAuthenticatedProfessional,
        createPatient,
        db,
    }) => {
        const professional = await createAuthenticatedProfessional({additionalRoles: ['OWNER']});
        const patient = await createPatient({
            clinicId: professional.clinicId,
            name: 'Wanda Espera',
            phone: '11987654321',
        });
        const other = await createPatient({clinicId: professional.clinicId, name: 'Otto Cancelou'});
        const tomorrow = new Date(Date.now() + DAY_MS);
        const startAt = new Date(
            Date.UTC(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth(), tomorrow.getUTCDate(), 14, 0)
        );
        const cancelled = await createTestAppointment({
            clinicId: professional.clinicId,
            patientId: other.id,
            memberId: professional.clinicMemberId,
            startAt,
        });

        await db.appointment.update({
            where: {id: cancelled.id},
            data: {status: 'CANCELLED', canceledAt: new Date()},
        });

        await page.goto(`/patients/${patient.id}`);
        await page.getByRole('button', {name: 'Lista de espera'}).click();
        const dialog = page.getByRole('dialog', {name: 'Colocar Wanda Espera na lista de espera'});

        await dialog.getByLabel('Observação').fill('Prefere cedo');
        await dialog.getByRole('button', {name: 'Adicionar'}).click();
        await expect(dialog).toHaveCount(0);
        await expect(page.getByText('Paciente adicionado à lista de espera.')).toBeVisible();

        const entry = await db.waitlistEntry.findFirst({where: {patientId: patient.id}});

        expect(entry).toMatchObject({status: 'ACTIVE', note: 'Prefere cedo', professionalMemberId: null});

        await page.goto('/reception');
        const panel = page.getByRole('region', {name: 'Lista de espera'});

        await expect(panel.getByRole('listitem').filter({hasText: 'Prefere cedo'})).toContainText('Wanda Espera');

        await panel.getByRole('button', {name: 'Oferecer horário a Wanda Espera'}).click();
        await expect(page.getByText('Oferta enviada.')).toBeVisible();
        await expect(panel).toContainText('Oferta enviada, aguardando resposta');

        await panel.getByRole('button', {name: 'Agendar Wanda Espera no horário'}).click();
        await expect(page.getByText('Consulta agendada pela lista de espera.')).toBeVisible();

        await expect
            .poll(async () => (await db.waitlistEntry.findUnique({where: {id: entry?.id ?? ''}}))?.status)
            .toBe('BOOKED');
        const booked = await db.appointment.findFirst({
            where: {patientId: patient.id, startAt, status: {not: 'CANCELLED'}},
        });

        expect(booked).toMatchObject({attendedByMemberId: professional.clinicMemberId});
        await expect(panel.getByRole('button', {name: 'Oferecer horário a Wanda Espera'})).toHaveCount(0);
    });

    test('a professional sees the waitlist but cannot offer slots', async ({page, createAuthenticatedProfessional}) => {
        await createAuthenticatedProfessional();
        await page.goto('/reception');
        await expect(page.getByRole('region', {name: 'Lista de espera'})).toBeVisible();
        await expect(page.getByRole('combobox', {name: 'Canal'})).toHaveCount(0);
    });
});
