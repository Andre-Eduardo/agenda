import {Given, When} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

/**
 * Saves the id of a standard form template (installed at boot) by its code.
 *
 * Example:
 *   Given the standard form template "escala_phq9" is saved as "phq9"
 */
Given(
    'the standard form template {string} is saved as {string}',
    async function (this: Context, code: string, key: string) {
        const template = await this.prisma.formTemplate.findUniqueOrThrow({where: {code}});

        this.setVariableId('form-template', key, template.id);
    }
);

/**
 * Applies a frequency scale (PHQ-9 = 9 items, GAD-7 = 7 items, answers 0 to 3) to a patient and
 * completes it with answers that add up to the given total. The template key must be the field
 * prefix of the scale ("phq9", "gad7").
 *
 * Example:
 *   When I complete the "phq9" scale with 9 items for patient "maria" scoring 12
 */
When(
    'I complete the {string} scale with {int} items for patient {string} scoring {int}',
    async function (this: Context, templateKey: string, items: number, patientKey: string, total: number) {
        const templateId = this.getVariableId('form-template', templateKey);
        const patientId = this.getVariableId('patient', patientKey);
        const started = await this.agent.post(`/api/v1/patients/${patientId}/forms`).send({templateId});

        chai.expect(started.status, JSON.stringify(started.body)).to.equal(201);

        let remaining = total;
        const answers = Array.from({length: items}, (_, index) => {
            const value = Math.min(3, remaining);

            remaining -= value;

            return {fieldId: `${templateKey}_${index + 1}`, valueText: String(value)};
        });

        const completed = await this.agent
            .post(`/api/v1/patients/${patientId}/forms/${started.body.id}/complete`)
            .send({answers});

        chai.expect(completed.status, JSON.stringify(completed.body)).to.equal(201);
        this.variables.lastResponse = completed.body;
    }
);

/**
 * Applies a form to a patient and completes it with the answers of the doc string (JSON array).
 *
 * Example:
 *   When I complete the form "evolucao" for patient "joao" with the answers:
 *       """JSON
 *       [{"fieldId": "eva", "valueNumber": 6}]
 *       """
 */
When(
    'I complete the form {string} for patient {string} with the answers:',
    async function (this: Context, templateKey: string, patientKey: string, answersJson: string) {
        const templateId = this.getVariableId('form-template', templateKey);
        const patientId = this.getVariableId('patient', patientKey);
        const started = await this.agent.post(`/api/v1/patients/${patientId}/forms`).send({templateId});

        chai.expect(started.status, JSON.stringify(started.body)).to.equal(201);

        const completed = await this.agent
            .post(`/api/v1/patients/${patientId}/forms/${started.body.id}/complete`)
            .send({answers: JSON.parse(answersJson)});

        chai.expect(completed.status, JSON.stringify(completed.body)).to.equal(201);
        this.variables.lastResponse = completed.body;
    }
);
