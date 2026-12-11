import {Given, Then} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

/**
 * Fills the council registration of a professional, using the signed-in session.
 *
 * Example:
 *   Given the professional "dr_freud" is registered in council "CRP" of "SP" under number "06/123456"
 */
Given(
    'the professional {string} is registered in council {string} of {string} under number {string}',
    async function (this: Context, key: string, council: string, councilState: string, registrationNumber: string) {
        const professionalId = this.getVariableId('professional', key);
        const response = await this.agent
            .put(`/api/v1/professionals/${professionalId}`)
            .send({council, councilState, registrationNumber});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(200);
    }
);

/**
 * Checks the first record of the last paginated response.
 *
 * Example:
 *   Then the first record should have kind "ISSUED_DOCUMENT" and confidentiality "AUTHOR_ONLY"
 */
Then(
    'the first record should have kind {string} and confidentiality {string}',
    function (this: Context, kind: string, confidentiality: string) {
        const response = this.variables.lastResponse as {
            data?: Array<{recordKind?: string | null; confidentiality?: string; title?: string | null}>;
        };
        const record = response.data?.[0];

        chai.expect(record, JSON.stringify(response)).to.not.equal(undefined);
        chai.expect(record?.recordKind).to.equal(kind);
        chai.expect(record?.confidentiality).to.equal(confidentiality);
    }
);

/**
 * Creates a patient whose responsible professional is the given one, using the signed-in session.
 *
 * Example:
 *   And the physiotherapist "dr_fisio" has the patient "physio_patient"
 */
Given(
    'the physiotherapist {string} has the patient {string}',
    async function (this: Context, professionalKey: string, patientKey: string) {
        const response = await this.agent.post('/api/v1/patients').send({
            name: `Paciente de ${professionalKey}`,
            documentId: '654.321.987-00',
            responsibleProfessionalId: this.getVariableId('professional', professionalKey),
        });

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(201);
        this.setVariableId('patient', patientKey, response.body.id as string);
    }
);
