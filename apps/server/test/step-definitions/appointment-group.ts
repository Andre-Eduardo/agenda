import {When, Then, type DataTable} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';
import {multipleEntries} from '../support/data-table-converters';

When('two patients concurrently request a place in the group:', async function (this: Context, table: DataTable) {
    const requests = multipleEntries(this, table);

    chai.expect(requests).to.have.length(2);

    const responses = await Promise.all(
        requests.map((body) => this.agent.post('/api/v1/appointments').send({...body, type: 'PROCEDURE'}))
    );

    this.variables.lastResponse = responses.map(({status, body}) => ({status, detail: body.detail}));
});

Then('one patient books the last place and the other receives group_full', function (this: Context) {
    chai.expect(this.variables.lastResponse).to.have.deep.members([
        {status: 201, detail: undefined},
        {status: 409, detail: 'appointment.group_full'},
    ]);
});
