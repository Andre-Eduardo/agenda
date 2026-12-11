import {expect, test} from '@fixtures/test';
import {createTestAppointment} from '@lib/factories';
import {uuidv7} from 'uuidv7';

test.describe('Attendance queue: called, started and left', () => {
    test('calling does not start the visit; the reception can start, requeue or record that the patient left', async ({
        createProfessional,
        createAuthenticatedClinicMember,
        createPatient,
        receptionPage,
        db,
    }) => {
        const professional = await createProfessional();
        const secretary = await createAuthenticatedClinicMember({clinicId: professional.clinicId, role: 'SECRETARY'});
        const now = new Date();
        await db.professionalAgendaAccess.create({
            data: {
                id: uuidv7(),
                clinicId: professional.clinicId,
                granteeMemberId: secretary.id,
                professionalMemberId: professional.clinicMemberId,
                createdAt: now,
                updatedAt: now,
            },
        });
        const first = await createPatient({clinicId: professional.clinicId, grantAccessTo: [secretary.id]});
        const second = await createPatient({clinicId: professional.clinicId, grantAccessTo: [secretary.id]});
        const startAt = new Date();
        const firstAppointment = await createTestAppointment({
            clinicId: professional.clinicId,
            patientId: first.id,
            memberId: professional.clinicMemberId,
            startAt,
        });
        const secondAppointment = await createTestAppointment({
            clinicId: professional.clinicId,
            patientId: second.id,
            memberId: professional.clinicMemberId,
            startAt: new Date(startAt.getTime() + 60 * 60 * 1000),
        });

        await receptionPage.navigate();
        await receptionPage.verifyPageLoaded();

        for (const patient of [first, second]) {
            const row = receptionPage.appointment(patient.name);

            await row.getByRole('button', {name: 'Registrar chegada'}).click();
            await expect(row).toContainText('Chegou');
        }

        const queue = receptionPage.page.getByRole('region', {name: 'Fila de atendimento'});
        const firstEntry = queue.getByRole('listitem').filter({hasText: first.name});
        const secondEntry = queue.getByRole('listitem').filter({hasText: second.name});

        // Call: status becomes CALLED, the visit has not started.
        await firstEntry.getByRole('button', {name: 'Chamar', exact: true}).click();
        const callDialog = receptionPage.page.getByRole('dialog', {name: 'Chamar paciente'});
        await callDialog.getByLabel('Sala ou local').fill('Sala 1');
        await callDialog.getByRole('button', {name: 'Chamar', exact: true}).click();
        await expect(firstEntry).toContainText('Chamado há 0 min');
        await expect(firstEntry.getByRole('button', {name: 'Finalizar'})).toHaveCount(0);
        await expect
            .poll(async () => (await db.appointment.findUnique({where: {id: firstAppointment.id}}))?.status)
            .toBe('CALLED');

        // Back to the queue, then call again and start.
        await firstEntry.getByRole('button', {name: 'Voltar para a fila'}).click();
        await expect(firstEntry).toContainText('Aguardando chamada');
        await firstEntry.getByRole('button', {name: 'Chamar', exact: true}).click();
        await callDialog.getByRole('button', {name: 'Chamar', exact: true}).click();
        await expect(firstEntry).toContainText('Chamado há');
        await firstEntry.getByRole('button', {name: 'Iniciar'}).click();
        await expect(firstEntry).toContainText('Em atendimento');
        await expect(firstEntry.getByRole('button', {name: 'Finalizar'})).toBeVisible();
        const started = await db.appointment.findUnique({where: {id: firstAppointment.id}});
        expect(started).toMatchObject({status: 'IN_PROGRESS', startedAt: expect.any(Date), calledAt: expect.any(Date)});

        // The second patient leaves before being seen: recorded apart from a no-show.
        await secondEntry.getByRole('button', {name: 'Não aguardou'}).click();
        const leftDialog = receptionPage.page.getByRole('dialog', {name: 'Paciente não aguardou'});
        await leftDialog.getByLabel('Motivo (opcional)').fill('Precisou sair');
        await leftDialog.getByRole('button', {name: 'Registrar'}).click();
        await expect(secondEntry).toHaveCount(0);
        await expect
            .poll(async () => db.appointment.findUnique({where: {id: secondAppointment.id}}))
            .toMatchObject({status: 'LEFT', leftReason: 'Precisou sair', leftAt: expect.any(Date)});
    });
});
