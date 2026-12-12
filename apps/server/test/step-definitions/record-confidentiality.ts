import {randomUUID} from 'node:crypto';
import {Given, Then} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

/**
 * Checks the placeholder title of the first record of the last paginated response.
 *
 * Example:
 *   Then the first record title should mention "Sessão de psicologia" and "conteúdo sigiloso"
 */
Then(
    'the first record title should mention {string} and {string}',
    function (this: Context, first: string, second: string) {
        const response = this.variables.lastResponse as {data?: Array<{title?: string | null}>};
        const title = response.data?.[0]?.title ?? '';

        chai.expect(title).to.contain(first);
        chai.expect(title).to.contain(second);
    }
);

/**
 * Turns an existing clinic member into a professional, using the signed-in manager session.
 *
 * Example:
 *   Given the clinic member "dr_freud" becomes a professional with specialty "Psicologia clínica"
 */
Given(
    'the clinic member {string} becomes a professional with specialty {string}',
    async function (this: Context, memberKey: string, specialty: string) {
        const memberId = this.getVariableId('clinicMember', memberKey);
        const response = await this.agent.post(`/api/v1/professionals/${memberId}`).send({specialty});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(201);
        this.setVariableId('professional', memberKey, response.body.id as string);
    }
);

/**
 * Seeds a read grant made by the record author (the API path is covered by its own scenario).
 *
 * Example:
 *   Given the author of record "session" granted "dr_wilson" read access
 */
Given(
    'the author of record {string} granted {string} read access',
    async function (this: Context, recordKey: string, memberKey: string) {
        const record = await this.prisma.record.findUniqueOrThrow({
            where: {id: this.getVariableId('record', recordKey)},
        });
        const now = new Date();

        await this.prisma.documentPermission.create({
            data: {
                id: randomUUID(),
                clinicId: record.clinicId,
                memberId: this.getVariableId('clinicMember', memberKey),
                entityType: 'RECORD',
                entityId: record.id,
                canView: true,
                grantedByMemberId: record.createdByMemberId,
                reason: 'Supervisão clínica',
                createdAt: now,
                updatedAt: now,
            },
        });
    }
);

/**
 * The care history lists when and with whom, never the appointment note (it may hold clinical text).
 *
 * Example:
 *   Then the care history should not expose appointment notes
 */
Then('the care history should not expose appointment notes', function (this: Context) {
    const response = this.variables.lastResponse as {appointments?: Array<Record<string, unknown>>};

    for (const appointment of response.appointments ?? []) {
        chai.expect(appointment).to.not.have.property('note');
        chai.expect(appointment).to.not.have.property('canceledReason');
    }
});
