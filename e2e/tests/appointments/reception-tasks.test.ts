import {expect, test} from '@fixtures/test';
import {createTestAppointment} from '@lib/factories';
import {uuidv7} from 'uuidv7';

test.describe('Reception tasks from the visit outcome', () => {
    test('finishing with a return creates a to-do that closes when the return is booked', async ({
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
        const patient = await createPatient({clinicId: professional.clinicId, grantAccessTo: [secretary.id]});
        const appointment = await createTestAppointment({
            clinicId: professional.clinicId,
            patientId: patient.id,
            memberId: professional.clinicMemberId,
            startAt: now,
        });

        await db.appointment.update({
            where: {id: appointment.id},
            data: {status: 'IN_PROGRESS', arrivedAt: now, calledAt: now, startedAt: now},
        });

        await receptionPage.navigate();
        await receptionPage.verifyPageLoaded();

        const queue = receptionPage.page.getByRole('region', {name: 'Fila de atendimento'});
        const entry = queue.getByRole('listitem').filter({hasText: patient.name});

        await entry.getByRole('button', {name: 'Finalizar'}).click();
        const finish = receptionPage.page.getByRole('dialog', {name: 'Finalizar atendimento'});

        await finish.getByRole('radio', {name: 'Retorno'}).click();
        await finish.getByRole('button', {name: '15 dias'}).click();
        await finish.getByLabel('Recado para a recepção (opcional)').fill('Trazer exames');
        await finish.getByRole('button', {name: 'Finalizar'}).click();
        await expect(finish).toHaveCount(0);

        const tasks = receptionPage.page.getByRole('region', {name: 'Pendências'});
        const task = tasks.getByRole('listitem', {name: `Agendar retorno: ${patient.name}`});

        await expect(task).toContainText('Trazer exames');
        const outcome = await db.attendanceOutcome.findUnique({where: {appointmentId: appointment.id}});
        expect(outcome).toMatchObject({type: 'RETURN', returnInDays: 15, message: 'Trazer exames'});

        await task.getByRole('link', {name: 'Agendar retorno'}).click();
        const booking = receptionPage.page.getByRole('dialog', {name: 'Novo agendamento'});

        await expect(booking).toContainText(patient.name);
        await booking.getByRole('button', {name: 'Agendar consulta'}).click();
        await expect(receptionPage.page).toHaveURL(/\/reception/);
        await expect(tasks.getByRole('listitem', {name: `Agendar retorno: ${patient.name}`})).toHaveCount(0);
        await expect
            .poll(async () => (await db.receptionTask.findFirst({where: {appointmentId: appointment.id}}))?.resolution)
            .toBe('AUTO_DONE');
    });
});
