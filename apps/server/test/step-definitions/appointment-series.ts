import {Then, When} from '@cucumber/cucumber';
import type {DataTable} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';
import {resolveReferences} from '../support/parser';
import {requestContext} from './request';

type Occurrence = {index: number | null; date: string; status: string; skipped: boolean};
type Session = {id: string; seriesIndex: number; startAt: string; status: string};
type SeriesBody = {id: string; appointments: Session[]};

/**
 * Checks every date of the last series preview, in order. An empty index means a skipped date.
 *
 * Example:
 *   Then the series preview is:
 *     | date       | index | status  | skipped |
 *     | 2027-11-15 |       | HOLIDAY | true    |
 */
Then('the series preview is:', function (this: Context, table: DataTable) {
    const {occurrences} = (requestContext.response?.body ?? {occurrences: []}) as {occurrences: Occurrence[]};
    const expected = table.hashes().map((row) => ({
        date: resolveReferences(this, row.date),
        index: row.index === '' ? null : Number(row.index),
        status: row.status,
        skipped: row.skipped === 'true',
    }));

    chai.expect(occurrences.map(({date, index, status, skipped}) => ({date, index, status, skipped}))).to.deep.equal(
        expected
    );
});

/**
 * Checks the sessions of the last series response, in order. Only the given columns are compared.
 *
 * Example:
 *   Then the series sessions are:
 *     | index | status    |
 *     | 1     | SCHEDULED |
 */
Then('the series sessions are:', function (this: Context, table: DataTable) {
    const series = requestContext.response?.body as SeriesBody;

    this.variables.lastSeriesId = series.id;

    const rows = table.hashes();

    chai.expect(series.appointments, JSON.stringify(series)).to.have.length(rows.length);

    for (const [position, row] of rows.entries()) {
        const session = series.appointments[position];

        chai.expect(session.seriesIndex).to.equal(Number(row.index));
        chai.expect(session.status).to.equal(row.status);

        if (row.startAt !== undefined) {
            chai.expect(session.startAt).to.equal(resolveReferences(this, row.startAt));
        }
    }
});

/**
 * Cancels sessions of the last series created or read, starting from the given session.
 *
 * Example:
 *   When I cancel the series from session 3 with scope "FOLLOWING" and reason "Paciente viajou"
 */
When(
    'I cancel the series from session {int} with scope {string} and reason {string}',
    async function (this: Context, sessionIndex: number, scope: string, reason: string) {
        const last = requestContext.response?.body as SeriesBody;
        const seriesId = this.variables.lastSeriesId ?? last.id;
        const current = await this.agent.get(`/api/v1/appointment-series/${seriesId}`);

        chai.expect(current.status, JSON.stringify(current.body)).to.equal(200);

        const anchor = (current.body as SeriesBody).appointments.find(
            (session) => session.seriesIndex === sessionIndex
        );
        const response = await this.agent
            .post(`/api/v1/appointment-series/${seriesId}/cancel`)
            .set(requestContext.headers)
            .send({scope, appointmentId: anchor?.id, reason});

        requestContext.response = response;
        this.variables.lastSeriesId = seriesId;
        this.variables.lastResponse = response.body;
    }
);
