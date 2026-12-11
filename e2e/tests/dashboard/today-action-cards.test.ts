import {expect, test} from '@fixtures/test';
import {createTestAppointment} from '@lib/factories';

test.describe('Today dashboard action cards', () => {
    test('each card opens the screen where the work is done', async ({
        page,
        dashboardPage,
        createAuthenticatedProfessional,
        createPatient,
        db,
    }) => {
        const professional = await createAuthenticatedProfessional({additionalRoles: ['OWNER']});
        const patient = await createPatient({clinicId: professional.clinicId, name: 'Paula Painel'});
        const finishedAt = new Date(Date.now() - 2 * 3_600_000);
        const finished = await createTestAppointment({
            clinicId: professional.clinicId,
            patientId: patient.id,
            memberId: professional.clinicMemberId,
            startAt: finishedAt,
        });

        await db.appointment.update({
            where: {id: finished.id},
            data: {status: 'COMPLETED', arrivedAt: finishedAt, calledAt: finishedAt, startedAt: finishedAt},
        });

        await dashboardPage.navigate();
        const cards = page.getByTestId('today-action-cards');

        // O gestor vê dinheiro primeiro.
        await expect(cards.getByRole('region').first()).toHaveAccessibleName('Previsto hoje');

        const evolutions = cards.getByRole('region', {name: 'Evoluções pendentes'});

        await expect(evolutions).toContainText('1');
        await expect(evolutions.getByRole('link', {name: /Paula Painel/})).toBeVisible();

        const destinations: Array<[string, string, RegExp]> = [
            ['Previsto hoje', 'Abrir relatório', /\/reports\?.*report=overview/],
            ['Sem confirmação (7 dias)', 'Abrir confirmações', /\/appointments\?.*from=/],
            ['Agenda de hoje', 'Abrir fila', /\/reception$/],
            ['Pendências da recepção', 'Abrir pendências', /\/reception$/],
            ['Acontecendo agora', 'Abrir fila do dia', /\/reception$/],
            [
                'Evoluções pendentes',
                'Abrir evolução pendente',
                new RegExp(`/patients/${patient.id}/records/new\\?appointmentId=${finished.id}`),
            ],
        ];

        for (const [card, link, url] of destinations) {
            await dashboardPage.navigate();
            await cards.getByRole('region', {name: card}).getByRole('link', {name: link}).click();
            await expect(page).toHaveURL(url);
        }
    });

    test('a secretary sees no money nor pending notes', async ({
        dashboardPage,
        createProfessional,
        createAuthenticatedClinicMember,
        page,
    }) => {
        const professional = await createProfessional();

        await createAuthenticatedClinicMember({clinicId: professional.clinicId, role: 'SECRETARY'});
        await dashboardPage.navigate();
        const cards = page.getByTestId('today-action-cards');

        await expect(cards.getByRole('region', {name: 'Agenda de hoje'})).toBeVisible();
        await expect(cards.getByRole('region', {name: 'Pendências da recepção'})).toBeVisible();
        await expect(cards.getByRole('region', {name: 'Previsto hoje'})).toHaveCount(0);
        await expect(cards.getByRole('region', {name: 'Evoluções pendentes'})).toHaveCount(0);
    });
});
