import {Then, When} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

Then('I save the first-access token from the response for {string}', function (this: Context, key: string) {
    const response = this.variables.lastResponse;

    if (
        !response ||
        typeof response !== 'object' ||
        !('activationUrl' in response) ||
        typeof response.activationUrl !== 'string'
    ) {
        throw new Error('Expected a first-access URL');
    }

    const url = new URL(response.activationUrl);
    const token = url.searchParams.get('token');

    chai.expect(url.pathname).to.equal('/auth/reset-password');
    chai.expect(token).to.be.a('string');
    this.setVariableId('accessToken', key, token ?? '');
});

When('I create and link a professional at the same time', async function (this: Context) {
    const {contextId} = this.variables;
    const responses = await Promise.all([
        this.agent.post('/api/v1/clinic-members/accounts').send({
            name: 'Maria Silva',
            username: `maria_${contextId}`,
            email: `maria_${contextId}@example.com`,
            roles: ['PROFESSIONAL'],
        }),
        this.agent.post('/api/v1/clinic-members/invite-by-email').send({
            email: `wilson_${contextId}@example.com`,
            roles: ['PROFESSIONAL'],
        }),
    ]);

    this.variables.lastResponse = responses.map(({status, body}: {status: number; body: {detail?: string}}) => ({
        status,
        detail: body.detail,
    }));
});

Then('only one professional should get the last seat', function (this: Context) {
    const responses = this.variables.lastResponse;

    chai.expect(responses).to.have.deep.members([
        {status: 201, detail: undefined},
        {status: 409, detail: 'clinic_license.seat_limit_reached'},
    ]);
});
