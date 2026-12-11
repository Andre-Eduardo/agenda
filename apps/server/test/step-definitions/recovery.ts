import {Given, Then, When} from '@cucumber/cucumber';
import type {DataTable} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

const DAY_MS = 86_400_000;

let patients = 0;

function expectStatus(response: {status: number; body: unknown}, status: number): void {
    chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);
}

const STATUS = {
    completed: 'COMPLETED',
    'no-show': 'NO_SHOW',
    'left without being seen': 'LEFT',
    scheduled: 'SCHEDULED',
} as const;

function isKnownStatus(value: string): value is keyof typeof STATUS {
    return value in STATUS;
}

async function ensurePatient(context: Context, key: string): Promise<string> {
    const known = context.variables.ids.patient?.[key];

    if (typeof known === 'string') return known;

    patients += 1;
    const response = await context.agent.post('/api/v1/patients').send({
        name: `Recovery ${key}`,
        documentId: `333.444.555-${String(patients).padStart(2, '0')}`,
        phone: '11987654321',
    });

    expectStatus(response, 201);
    context.setVariableId('patient', key, response.body.id as string);

    return response.body.id as string;
}

async function book(
    context: Context,
    patientKey: string,
    appointmentKey: string,
    startAt: Date,
    memberKey: string,
    procedureKey: string | null
): Promise<string> {
    const patientId = await ensurePatient(context, patientKey);
    const response = await context.agent.post('/api/v1/appointments').send({
        patientId,
        attendedByMemberId: context.getVariableId('clinicMember', memberKey),
        procedureId: procedureKey === null ? undefined : context.getVariableId('procedure', procedureKey),
        startAt: startAt.toISOString(),
        endAt: new Date(startAt.getTime() + 30 * 60_000).toISOString(),
        type: 'FIRST_VISIT',
        retroactive: true,
        confirmOutsideAvailability: true,
    });

    expectStatus(response, 201);
    context.setVariableId('appointment', appointmentKey, response.body.id as string);

    return response.body.id as string;
}

/**
 * Example:
 *   Given a procedure "Limpeza" with a return every 30 days for 180 BRL
 */
Given(
    'a procedure {string} with a return every {int} days for {int} BRL',
    async function (this: Context, name: string, days: number, price: number) {
        const response = await this.agent.post('/api/v1/procedures').send({
            name,
            durationMinutes: 30,
            color: 'BLUE',
            priceInCents: price * 100,
            modality: 'IN_PERSON',
            returnCycleDays: days,
        });

        expectStatus(response, 201);
        this.setVariableId('procedure', name, response.body.id as string);
    }
);

async function pastVisit(
    context: Context,
    patientKey: string,
    status: string,
    days: number,
    memberKey: string,
    procedureKey: string | null
): Promise<void> {
    if (!isKnownStatus(status)) throw new Error(`Unknown visit status "${status}"`);

    const id = await book(
        context,
        patientKey,
        `${patientKey}-${days}`,
        new Date(Date.now() - days * DAY_MS),
        memberKey,
        procedureKey
    );

    await context.prisma.appointment.update({where: {id}, data: {status: STATUS[status]}});
}

/**
 * Example:
 *   Given "ana" had a "no-show" visit 3 days ago with "dr_house"
 *   Given "bia" had a "completed" visit 40 days ago with "dr_house" for "Limpeza"
 */
Given(
    '{string} had a {string} visit {int} days ago with {string}',
    async function (this: Context, patientKey: string, status: string, days: number, memberKey: string) {
        await pastVisit(this, patientKey, status, days, memberKey, null);
    }
);

Given(
    '{string} had a {string} visit {int} days ago with {string} for {string}',
    async function (
        this: Context,
        patientKey: string,
        status: string,
        days: number,
        memberKey: string,
        procedure: string
    ) {
        await pastVisit(this, patientKey, status, days, memberKey, procedure);
    }
);

/**
 * Example:
 *   Given "caio" has a visit in 1 day with "dr_house"
 */
Given(
    '{string} has a visit in {int} day(s) with {string}',
    async function (this: Context, patientKey: string, days: number, memberKey: string) {
        await book(this, patientKey, `${patientKey}+${days}`, new Date(Date.now() + days * DAY_MS), memberKey, null);
    }
);

When(
    '{string} books a visit in {int} day(s) with {string}',
    async function (this: Context, patientKey: string, days: number, memberKey: string) {
        await book(this, patientKey, `${patientKey}+${days}`, new Date(Date.now() + days * DAY_MS), memberKey, null);
    }
);

/**
 * Example:
 *   When I record a "NO_ANSWER" recovery contact by "PHONE" for "ana" in the "NO_SHOW" queue
 */
When(
    'I record a {string} recovery contact by {string} for {string} in the {string} queue',
    async function (this: Context, status: string, channel: string, patientKey: string, queue: string) {
        const response = await this.agent.post('/api/v1/recovery/actions').send({
            patientId: this.getVariableId('patient', patientKey),
            queue,
            status,
            channel,
            note: 'Liguei e ninguém atendeu',
        });

        expectStatus(response, 201);
    }
);

/**
 * Example:
 *   When I send the recovery message by "WHATSAPP" to "ana" in the "NO_SHOW" queue
 */
When(
    'I send the recovery message by {string} to {string} in the {string} queue',
    async function (this: Context, channel: string, patientKey: string, queue: string) {
        const response = await this.agent
            .post(`/api/v1/recovery/${this.getVariableId('patient', patientKey)}/message`)
            .send({queue, channel});

        expectStatus(response, 200);
        chai.expect(response.body).to.include({status: 'CONTACTED', channel, queue});
    }
);

/**
 * Lists the patients of a queue, in order. Optional second column: potential value in BRL.
 *
 * Example:
 *   Then the "NO_SHOW" recovery queue lists:
 *     | Recovery ana |
 */
Then('the {string} recovery queue lists:', async function (this: Context, queue: string, table: DataTable) {
    const response = await this.agent.get('/api/v1/recovery').query({queue});

    expectStatus(response, 200);
    const {items}: {items: Array<{patientName: string; valueBrl: number | null}>} = response.body;

    chai.expect(items.map((item) => item.patientName)).to.deep.equal(table.raw().map(([name]) => name));
    table.raw().forEach(([, value], index) => {
        if (value !== undefined) chai.expect(String(items[index]?.valueBrl)).to.equal(value);
    });
    chai.expect(response.body.total).to.equal(items.length);
});

Then('the {string} recovery queue is empty', async function (this: Context, queue: string) {
    const response = await this.agent.get('/api/v1/recovery').query({queue});

    expectStatus(response, 200);
    chai.expect(response.body.items).to.deep.equal([]);
});

/**
 * Example:
 *   Then the recovery summary shows 1 no-show, 1 overdue return and 1 unconfirmed
 */
Then(
    'the recovery summary shows {int} no-show(s), {int} overdue return(s) and {int} unconfirmed',
    async function (this: Context, noShow: number, overdue: number, unconfirmed: number) {
        const response = await this.agent.get('/api/v1/recovery/summary');

        expectStatus(response, 200);
        chai.expect([
            response.body.noShow.count,
            response.body.overdueReturn.count,
            response.body.unconfirmed.count,
        ]).to.deep.equal([noShow, overdue, unconfirmed]);
    }
);
