import {Given, Then} from '@cucumber/cucumber';
import type {DataTable} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

const HOUR_MS = 3_600_000;

/** Hora em Brasília agora, para manter as consultas de "hoje" dentro do dia local. */
function brasiliaHour(now: Date): number {
    return Number(
        new Intl.DateTimeFormat('en-US', {timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23'}).format(now)
    );
}

let slot = 0;

/** Um horário de hoje (dia local), 10 minutos depois do anterior, indo para o lado com mais folga do dia. */
function todaySlot(): Date {
    const now = new Date();
    const direction = brasiliaHour(now) < 12 ? 1 : -1;

    slot += 1;

    return new Date(Math.floor(now.getTime() / 60_000) * 60_000 + direction * (HOUR_MS / 6) * slot);
}

function expectOk(response: {status: number; body: unknown}, status = 200): void {
    chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);
}

/**
 * Books an appointment for a new patient with the given member, today or tomorrow, and moves it to
 * the given status: scheduled, confirmed, arrived, in progress, completed or no-show. An optional
 * price (BRL) is stored as the scheduled procedure price.
 *
 * Example:
 *   Given "ana" is booked today with "dr_house" and is "completed"
 *   Given "bia" is booked tomorrow with "dr_house" and is "scheduled" for 150 BRL
 */
async function bookWithStatus(
    context: Context,
    key: string,
    when: string,
    memberKey: string,
    status: string,
    priceBrl: number | null
): Promise<void> {
    const patient = await context.agent
        .post('/api/v1/patients')
        .send({name: `Dashboard ${key}`, documentId: `222.333.444-${String(10 + slot).padStart(2, '0')}`});

    expectOk(patient, 201);
    const startAt = when === 'tomorrow' ? new Date(todaySlot().getTime() + 24 * HOUR_MS) : todaySlot();
    let procedureId: string | undefined;

    if (priceBrl !== null) {
        const procedure = await context.agent.post('/api/v1/procedures').send({
            name: `Consulta ${key}`,
            durationMinutes: 5,
            color: 'BLUE',
            priceInCents: Math.round(priceBrl * 100),
            modality: 'IN_PERSON',
        });

        expectOk(procedure, 201);
        procedureId = procedure.body.id as string;
    }

    const appointment = await context.agent.post('/api/v1/appointments').send({
        patientId: patient.body.id,
        attendedByMemberId: context.getVariableId('clinicMember', memberKey),
        procedureId,
        startAt: startAt.toISOString(),
        endAt: new Date(startAt.getTime() + 5 * 60_000).toISOString(),
        type: 'FIRST_VISIT',
        retroactive: true,
        confirmOutsideAvailability: true,
    });

    expectOk(appointment, 201);
    const id = appointment.body.id as string;

    context.setVariableId('appointment', key, id);
    context.setVariableId('patient', key, patient.body.id as string);

    if (status === 'scheduled') return;

    if (status === 'confirmed') {
        expectOk(await context.agent.patch(`/api/v1/appointments/${id}/confirm`));

        return;
    }

    if (status === 'no-show') {
        await context.prisma.appointment.update({where: {id}, data: {status: 'NO_SHOW'}});

        return;
    }

    expectOk(await context.agent.patch(`/api/v1/appointments/${id}/checkin`));

    if (status === 'arrived') return;

    expectOk(await context.agent.post(`/api/v1/attendance/${id}/calls`).send({destination: 'Sala 1'}));
    expectOk(await context.agent.post(`/api/v1/attendance/${id}/start`).send({}));

    if (status === 'in progress') return;

    expectOk(await context.agent.post(`/api/v1/attendance/${id}/finish`));
}

Given(
    '{string} is booked {word} with {string} and is {string}',
    async function (this: Context, key: string, when: string, memberKey: string, status: string) {
        await bookWithStatus(this, key, when, memberKey, status, null);
    }
);

Given(
    '{string} is booked {word} with {string} and is {string} for {int} BRL',
    async function (this: Context, key: string, when: string, memberKey: string, status: string, price: number) {
        await bookWithStatus(this, key, when, memberKey, status, price);
    }
);

/**
 * Reads the today dashboard and compares the given fields (dot paths). Use "absent" for a block
 * that must not come in the response.
 *
 * Example:
 *   Then the today dashboard shows:
 *     | agenda.total | 3      |
 *     | money        | absent |
 */
Then('the today dashboard shows:', async function (this: Context, table: DataTable) {
    const response = await this.agent.get('/api/v1/dashboard/today');

    expectOk(response);

    for (const [path, expected] of table.raw()) {
        const actual = path
            .split('.')
            .reduce<unknown>(
                (value, segment) =>
                    value !== null && typeof value === 'object'
                        ? (value as Record<string, unknown>)[segment]
                        : undefined,
                response.body
            );

        if (expected === 'absent') {
            chai.expect(actual, path).to.equal(null);
        } else if (expected === 'present') {
            chai.expect(actual, path).to.not.equal(null);
            chai.expect(actual, path).to.not.equal(undefined);
        } else {
            chai.expect(String(actual), `${path} in ${JSON.stringify(response.body)}`).to.equal(expected);
        }
    }
});
