import {expect, test} from '@fixtures/test';
import {uuidv7} from 'uuidv7';

/** Data local (YYYY-MM-DD) daqui a `days` dias, no próximo dia da semana `weekday`. */
function nextWeekday(weekday: number, minDaysAhead: number): string {
    const date = new Date();

    date.setDate(date.getDate() + minDaysAhead);
    date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7));

    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function plusDays(date: string, days: number): string {
    return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

test.describe('Appointment series', () => {
    test('books weekly sessions skipping a clinic holiday after the preview', async ({
        createAuthenticatedProfessional,
        createPatient,
        appointmentListPage,
        db,
    }) => {
        const professional = await createAuthenticatedProfessional();
        const patient = await createPatient({clinicId: professional.clinicId});
        const startDate = nextWeekday(3, 7);
        const holidayDate = plusDays(startDate, 7);
        const now = new Date();

        await db.clinicHoliday.create({
            data: {
                id: uuidv7(),
                clinicId: professional.clinicId,
                date: new Date(`${holidayDate}T00:00:00.000Z`),
                name: 'Recesso da clínica',
                blocksAgenda: true,
                createdByMemberId: professional.clinicMemberId,
                createdAt: now,
                updatedAt: now,
            },
        });

        await appointmentListPage.navigate();
        await appointmentListPage.startNewAppointment(patient.name);
        await appointmentListPage.dateInput.fill(startDate);
        await appointmentListPage.timeInput.fill('07:00');

        const dialog = appointmentListPage.page.getByRole('dialog', {name: 'Novo agendamento'});

        await dialog.getByRole('checkbox', {name: 'Repetir (série de sessões)'}).check();
        await expect(dialog.getByRole('button', {name: 'Qua', pressed: true})).toBeVisible();
        await dialog.getByLabel('Número de sessões').fill('3');
        await dialog.getByRole('button', {name: 'Ver prévia'}).click();

        const preview = dialog.getByRole('list', {name: 'Prévia da série'});

        await expect(preview).toContainText('Recesso da clínica');
        await expect(dialog.getByRole('status').filter({hasText: 'sessões serão criadas'})).toContainText('3 sessões');
        await dialog.getByRole('button', {name: 'Criar 3 sessões'}).click();
        await expect(dialog).toHaveCount(0);

        const sessions = await db.appointment.findMany({
            where: {patientId: patient.id, seriesId: {not: null}},
            orderBy: {seriesIndex: 'asc'},
        });

        expect(sessions.map((session) => session.seriesIndex)).toEqual([1, 2, 3]);
        expect(sessions.map((session) => session.startAt.toISOString().slice(0, 10))).not.toContain(holidayDate);
        expect(new Set(sessions.map((session) => session.seriesId)).size).toBe(1);
    });
});
