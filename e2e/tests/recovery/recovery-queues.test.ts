import {expect, test} from '@fixtures/test';
import {createTestAppointment} from '@lib/factories';

const DAY_MS = 86_400_000;

test.describe('Recovery queues', () => {
    test('a missed visit leaves the queue after the contact is recorded', async ({
        page,
        createAuthenticatedProfessional,
        createPatient,
        db,
    }) => {
        const professional = await createAuthenticatedProfessional({additionalRoles: ['OWNER']});
        const patient = await createPatient({
            clinicId: professional.clinicId,
            name: 'Rita Recuperação',
            phone: '11987654321',
        });
        const missed = await createTestAppointment({
            clinicId: professional.clinicId,
            patientId: patient.id,
            memberId: professional.clinicMemberId,
            startAt: new Date(Date.now() - 3 * DAY_MS),
        });

        await db.appointment.update({where: {id: missed.id}, data: {status: 'NO_SHOW'}});

        await page.goto('/recovery');
        await expect(page.getByRole('heading', {name: 'Recuperação'})).toBeVisible();
        await expect(page.getByRole('tab', {name: /Faltas sem remarcação/})).toHaveAttribute('aria-selected', 'true');

        const item = page.getByRole('listitem', {name: 'Rita Recuperação'});

        await expect(item).toContainText('Faltou em');
        await expect(item.getByRole('link', {name: 'Agendar'})).toHaveAttribute(
            'href',
            new RegExp(`returnFor=${missed.id}.*back=recovery`)
        );

        await item.getByRole('button', {name: 'Enviar mensagem'}).click();
        const messageDialog = page.getByRole('dialog', {name: 'Mensagem para Rita Recuperação'});

        await expect(messageDialog.getByLabel('Mensagem')).toHaveValue(/^Olá, Rita!/);
        await messageDialog.getByRole('button', {name: 'Cancelar'}).click();
        await expect(messageDialog).toHaveCount(0);

        await item.getByRole('button', {name: 'Registrar contato'}).click();
        const contactDialog = page.getByRole('dialog', {name: 'Contato com Rita Recuperação'});

        await contactDialog.getByLabel('Resultado').selectOption('NO_ANSWER');
        await contactDialog.getByLabel('Observação').fill('Caixa postal');
        await contactDialog.getByRole('button', {name: 'Salvar'}).click();
        await expect(contactDialog).toHaveCount(0);
        await expect(page.getByText('Contato registrado.')).toBeVisible();

        await expect(page.getByRole('listitem', {name: 'Rita Recuperação'})).toHaveCount(0);
        const action = await db.recoveryAction.findFirst({where: {patientId: patient.id}});

        expect(action).toMatchObject({queue: 'NO_SHOW', status: 'NO_ANSWER', channel: 'PHONE', note: 'Caixa postal'});
    });

    test('a professional without the permission does not see the menu entry', async ({
        page,
        createAuthenticatedProfessional,
    }) => {
        await createAuthenticatedProfessional();
        await page.goto('/dashboard');
        await expect(page.getByRole('link', {name: 'Recuperação', exact: true})).toHaveCount(0);
    });
});
