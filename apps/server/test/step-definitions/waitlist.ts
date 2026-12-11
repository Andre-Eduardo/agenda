import {Given, Then, When} from '@cucumber/cucumber';
import type {DataTable} from '@cucumber/cucumber';
import {uuidv7} from 'uuidv7';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';
import {requestContext} from './request';

let patients = 0;

type Opening = {
    memberId: string;
    startAt: string;
    endAt: string;
    procedureId: string | null;
    sourceAppointmentId: string | null;
    candidates: Array<{entryId: string; patientName: string; limitReached: boolean}>;
};

const lastOffers = new Map<string, {offerId: string | null; skipped: string | null}>();

function expectStatus(response: {status: number; body: unknown}, status: number): void {
    chai.expect(response.status, JSON.stringify(response.body)).to.equal(status);
}

function patientName(key: string): string {
    return `Waitlist ${key}`;
}

async function addToWaitlist(context: Context, key: string, memberKey: string | null): Promise<void> {
    patients += 1;
    const patient = await context.agent.post('/api/v1/patients').send({
        name: patientName(key),
        documentId: `444.555.666-${String(patients).padStart(2, '0')}`,
        phone: '11987654321',
    });

    expectStatus(patient, 201);
    context.setVariableId('patient', key, patient.body.id as string);
    const entry = await context.agent.post('/api/v1/waitlist').send({
        patientId: patient.body.id,
        professionalMemberId: memberKey === null ? null : context.getVariableId('clinicMember', memberKey),
    });

    expectStatus(entry, 201);
    context.setVariableId('waitlist', key, entry.body.id as string);
}

async function openings(context: Context): Promise<Opening[]> {
    const response = await context.agent.get('/api/v1/waitlist/openings');

    expectStatus(response, 200);

    return response.body.data;
}

async function openingOf(context: Context, appointmentKey: string): Promise<Opening | undefined> {
    const appointmentId = context.getVariableId('appointment', appointmentKey);

    return (await openings(context)).find((opening) => opening.sourceAppointmentId === appointmentId);
}

/**
 * Example:
 *   Given "ana" is on the waitlist for "dr_house"
 *   Given "bia" is on the waitlist for any professional
 */
Given('{string} is on the waitlist for {string}', async function (this: Context, key: string, memberKey: string) {
    await addToWaitlist(this, key, memberKey);
});

Given('{string} is on the waitlist for any professional', async function (this: Context, key: string) {
    await addToWaitlist(this, key, null);
});

/**
 * Example:
 *   When the visit "caio+1" is cancelled
 */
When('the visit {string} is cancelled', async function (this: Context, appointmentKey: string) {
    const id = this.getVariableId('appointment', appointmentKey);
    const response = await this.agent.patch(`/api/v1/appointments/${id}/cancel`).send({reason: 'Paciente desmarcou'});

    expectStatus(response, 200);
});

Then('the slot of {string} is offered to:', async function (this: Context, appointmentKey: string, table: DataTable) {
    const opening = await openingOf(this, appointmentKey);

    chai.expect(opening, 'opening not found').to.not.equal(undefined);
    chai.expect(opening?.candidates.map((candidate) => candidate.patientName)).to.deep.equal(
        table.raw().map(([key]) => patientName(key))
    );
});

Then('there is no opening for {string}', async function (this: Context, appointmentKey: string) {
    chai.expect(await openingOf(this, appointmentKey)).to.equal(undefined);
});

/**
 * Example:
 *   Given "ana" already got 3 waitlist offers today
 */
Given('{string} already got {int} waitlist offers today', async function (this: Context, key: string, count: number) {
    const entry = await this.prisma.waitlistEntry.findUniqueOrThrow({where: {id: this.getVariableId('waitlist', key)}});
    const now = new Date();

    for (let index = 0; index < count; index += 1) {
        await this.prisma.waitlistOffer.create({
            data: {
                id: uuidv7(),
                clinicId: entry.clinicId,
                entryId: entry.id,
                patientId: entry.patientId,
                memberId: entry.professionalMemberId ?? entry.createdByMemberId,
                slotStart: new Date(now.getTime() + (index + 30) * 86_400_000),
                slotEnd: new Date(now.getTime() + (index + 30) * 86_400_000 + 1_800_000),
                channel: 'WHATSAPP',
                sentAt: now,
                sentByMemberId: entry.createdByMemberId,
                outcome: 'DECLINED',
                createdAt: now,
                updatedAt: now,
            },
        });
    }
});

/**
 * Example:
 *   When I offer the slot of "caio+1" by "WHATSAPP" to "ana, bia"
 */
When(
    'I offer the slot of {string} by {string} to {string}',
    async function (this: Context, appointmentKey: string, channel: string, keys: string) {
        const opening = await openingOf(this, appointmentKey);

        if (opening === undefined) throw new Error(`No opening for ${appointmentKey}`);

        const names = keys.split(',').map((key) => key.trim());
        const response = await this.agent.post('/api/v1/waitlist/offers').send({
            slot: {
                memberId: opening.memberId,
                startAt: opening.startAt,
                endAt: opening.endAt,
                procedureId: opening.procedureId,
                sourceAppointmentId: opening.sourceAppointmentId,
            },
            entryIds: names.map((key) => this.getVariableId('waitlist', key)),
            channel,
        });

        expectStatus(response, 200);

        for (const result of response.body.data as Array<{
            entryId: string;
            offer: {id: string} | null;
            skipped: string | null;
        }>) {
            const key = names.find((name) => this.getVariableId('waitlist', name) === result.entryId);

            if (key !== undefined) lastOffers.set(key, {offerId: result.offer?.id ?? null, skipped: result.skipped});
        }
    }
);

Then('the offer to {string} was sent', function (this: Context, key: string) {
    chai.expect(lastOffers.get(key)).to.include({skipped: null});
    chai.expect(lastOffers.get(key)?.offerId).to.be.a('string');
});

Then('the offer to {string} was skipped because {string}', function (this: Context, key: string, reason: string) {
    chai.expect(lastOffers.get(key)).to.deep.equal({offerId: null, skipped: reason});
});

/**
 * Example:
 *   When I accept the waitlist offer to "ana"
 *   Then the request should succeed with a 200 status code
 */
When('I {word} the waitlist offer to {string}', async function (this: Context, action: string, key: string) {
    const offerId = lastOffers.get(key)?.offerId;

    if (offerId == null) throw new Error(`No offer to ${key}`);

    requestContext.response = await this.agent.post(`/api/v1/waitlist/offers/${offerId}/${action}`).send({});
});

Then('the waitlist shows:', async function (this: Context, table: DataTable) {
    const response = await this.agent.get('/api/v1/waitlist').query({status: 'all'});

    expectStatus(response, 200);
    const statuses = new Map(
        (response.body.data as Array<{patientName: string; status: string}>).map((entry) => [
            entry.patientName,
            entry.status,
        ])
    );

    for (const [key, status] of table.raw()) {
        chai.expect(statuses.get(patientName(key)), key).to.equal(status);
    }
});

/**
 * Takes the freed slot for another patient through the normal booking flow.
 *
 * Example:
 *   When another patient takes the slot of "caio+1"
 */
When('another patient takes the slot of {string}', async function (this: Context, appointmentKey: string) {
    const source = await this.prisma.appointment.findUniqueOrThrow({
        where: {id: this.getVariableId('appointment', appointmentKey)},
    });

    patients += 1;
    const patient = await this.agent
        .post('/api/v1/patients')
        .send({name: 'Waitlist walk-in', documentId: `444.555.666-${String(patients).padStart(2, '0')}`});

    expectStatus(patient, 201);
    const response = await this.agent.post('/api/v1/appointments').send({
        patientId: patient.body.id,
        attendedByMemberId: source.attendedByMemberId,
        startAt: source.startAt.toISOString(),
        endAt: source.endAt.toISOString(),
        type: 'FIRST_VISIT',
        confirmOutsideAvailability: true,
    });

    expectStatus(response, 201);
});
