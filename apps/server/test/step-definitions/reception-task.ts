import {Given, Then, When} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

type Table = {rowsHash(): Record<string, string>; hashes(): Array<Record<string, string>>};

type TaskBody = {
    id: string;
    kind: string;
    patientName: string;
    detail: string | null;
    note: string | null;
    amountCents: number | null;
    dueDate: string | null;
    resolution: string | null;
};

const year = () => new Date().getUTCFullYear() + 1;

async function openTasks(context: Context): Promise<TaskBody[]> {
    const response = await context.agent.get('/api/v1/reception-tasks').query({status: 'open'});

    chai.expect(response.status, JSON.stringify(response.body)).to.equal(200);

    return response.body.items as TaskBody[];
}

/**
 * Calls and starts the visit, so it can be finished.
 *
 * Example:
 *   Given appointment "waiting" is in progress
 */
Given('appointment {string} is in progress', async function (this: Context, key: string) {
    const id = this.getVariableId('appointment', key);
    const call = await this.agent.post(`/api/v1/attendance/${id}/calls`).send({destination: 'Sala 1'});

    chai.expect(call.status, JSON.stringify(call.body)).to.equal(200);
    const start = await this.agent.post(`/api/v1/attendance/${id}/start`).send({});

    chai.expect(start.status, JSON.stringify(start.body)).to.equal(200);
});

/**
 * Finishes the visit with an outcome given as a vertical table. Numbers are sent as numbers.
 *
 * Example:
 *   When finishing appointment "waiting" with the outcome responds 200:
 *     | type         | RETURN |
 *     | returnInDays | 30     |
 */
When(
    'finishing appointment {string} with the outcome responds {int}:',
    async function (this: Context, key: string, status: number, table: Table) {
        const outcome = Object.fromEntries(
            Object.entries(table.rowsHash()).map(([field, value]) => [
                field,
                field === 'returnInDays' ? Number(value) : value,
            ])
        );
        const response = await this.agent
            .post(`/api/v1/attendance/${this.getVariableId('appointment', key)}/finish`)
            .send({outcome});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);
    }
);

When(
    'finishing appointment {string} without an outcome responds {int}',
    async function (this: Context, key: string, status: number) {
        const response = await this.agent
            .post(`/api/v1/attendance/${this.getVariableId('appointment', key)}/finish`)
            .send({});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);
    }
);

/**
 * Compares the open tasks (kind, patient key and the optional columns detail, note, amountCents,
 * dueInDays) in order.
 *
 * Example:
 *   Then the open reception tasks are:
 *     | kind            | patient | detail      |
 *     | SCHEDULE_RETURN | waiting |             |
 */
Then('the open reception tasks are:', async function (this: Context, table: Table) {
    const tasks = await openTasks(this);
    const expected = table.hashes();

    chai.expect(tasks.map((task) => `${task.kind}:${task.patientName}`)).to.deep.equal(
        expected.map((row) => `${row.kind}:Attendance ${row.patient}`)
    );

    expected.forEach((row, index) => {
        const task = tasks[index];

        if (row.detail !== undefined) chai.expect(task.detail ?? '').to.equal(row.detail);

        if (row.note !== undefined) chai.expect(task.note ?? '').to.equal(row.note);

        if (row.amountCents !== undefined) {
            chai.expect(task.amountCents === null ? '' : String(task.amountCents)).to.equal(row.amountCents);
        }

        if (row.dueInDays !== undefined) {
            const due = new Date(Date.now() + Number(row.dueInDays) * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

            chai.expect(task.dueDate).to.equal(due);
        }
    });
});

Then('there are no open reception tasks', async function (this: Context) {
    chai.expect(await openTasks(this)).to.deep.equal([]);
});

/**
 * Runs done or cancel on the open task of the given kind for the patient.
 *
 * Example:
 *   When the reception marks the "REFERRAL" task of "waiting" as "done" responds 200
 */
When(
    'the reception marks the {string} task of {string} as {string} responds {int}',
    async function (this: Context, kind: string, key: string, action: string, status: number) {
        const task = (await openTasks(this)).find(
            (candidate) => candidate.kind === kind && candidate.patientName === `Attendance ${key}`
        );

        chai.expect(task, `no open ${kind} task for ${key}`).to.not.equal(undefined);
        this.variables.lastReceptionTaskId = task?.id;
        const response = await this.agent.post(`/api/v1/reception-tasks/${task?.id}/${action}`).send({});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);
    }
);

Given('I note the open {string} task of {string}', async function (this: Context, kind: string, key: string) {
    const task = (await openTasks(this)).find(
        (candidate) => candidate.kind === kind && candidate.patientName === `Attendance ${key}`
    );

    chai.expect(task, `no open ${kind} task for ${key}`).to.not.equal(undefined);
    this.variables.lastReceptionTaskId = task?.id;
});

Then(
    'repeating {string} on the last reception task responds {int} with resolution {string}',
    async function (this: Context, action: string, status: number, resolution: string) {
        const response = await this.agent
            .post(`/api/v1/reception-tasks/${String(this.variables.lastReceptionTaskId)}/${action}`)
            .send({});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);

        if (status === 200) chai.expect(response.body.resolution).to.equal(resolution);
    }
);

/**
 * Books the return: a new appointment for the same patient with the same professional, later.
 *
 * Example:
 *   When the return of "waiting" is booked with "dr_house"
 */
When('the return of {string} is booked with {string}', async function (this: Context, key: string, memberKey: string) {
    const response = await this.agent.post('/api/v1/appointments').send({
        patientId: this.getVariableId('patient', key),
        attendedByMemberId: this.getVariableId('clinicMember', memberKey),
        startAt: `${year()}-08-05T09:00:00.000Z`,
        endAt: `${year()}-08-05T10:00:00.000Z`,
        type: 'RETURN',
    });

    chai.expect(response.status, JSON.stringify(response.body)).to.equal(201);
});

/**
 * Registers a payment for the visit with the given method, amount (BRL) and status.
 *
 * Example:
 *   Given appointment "waiting" has a "PIX" payment of 200 with status "PENDING"
 */
Given(
    'appointment {string} has a {string} payment of {int} with status {string}',
    async function (this: Context, key: string, paymentMethod: string, amountBrl: number, status: string) {
        const response = await this.agent
            .post(`/api/v1/appointments/${this.getVariableId('appointment', key)}/payment`)
            .send({paymentMethod, amountBrl, status});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(201);
    }
);

When('the payment of appointment {string} is marked as paid', async function (this: Context, key: string) {
    const response = await this.agent
        .patch(`/api/v1/appointments/${this.getVariableId('appointment', key)}/payment`)
        .send({status: 'PAID'});

    chai.expect(response.status, JSON.stringify(response.body)).to.equal(200);
});
