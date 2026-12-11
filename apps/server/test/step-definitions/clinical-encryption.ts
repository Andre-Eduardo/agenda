import {randomUUID} from 'crypto';
import {Given, Then} from '@cucumber/cucumber';
import {chai} from '../support/chai-setup';
import type {Context} from '../support/context';

const TEXT_COLUMNS = ['title', 'description', 'subjective', 'objective', 'assessment', 'plan', 'free_notes'];

type TextRow = Record<string, string | null>;

async function storedText(context: Context, recordId: string): Promise<TextRow> {
    const rows = await context.prisma.$queryRawUnsafe<TextRow[]>(
        `SELECT ${TEXT_COLUMNS.join(', ')} FROM record WHERE id = $1::uuid`,
        recordId
    );

    chai.expect(rows, `Record ${recordId} not found`).to.have.length(1);

    return rows[0] ?? {};
}

/** Lê a linha direto no banco, como faria quem tivesse acesso a ele ou a um dump. */
Then(
    'the record {string} should be stored encrypted without {string}',
    async function (this: Context, key: string, text: string) {
        const row = await storedText(this, this.getVariableId('record', key));
        const filled = Object.values(row).filter((value) => value !== null);

        chai.expect(filled).to.not.be.empty;

        for (const value of filled) {
            chai.expect(value).to.match(/^v1:[0-9a-f-]{36}:/);
        }

        chai.expect(JSON.stringify(row)).to.not.include(text);
    }
);

/** Linha gravada antes da cifra existir: copia os vínculos de outro registro e grava texto em claro. */
Given(
    'a record {string} was stored in plain text like {string} with description {string}',
    async function (this: Context, key: string, sourceKey: string, description: string) {
        const source = await this.prisma.record.findUniqueOrThrow({
            where: {id: this.getVariableId('record', sourceKey)},
        });
        const id = randomUUID();
        const now = new Date();

        await this.prisma.record.create({
            data: {
                id,
                clinicId: source.clinicId,
                patientId: source.patientId,
                createdByMemberId: source.createdByMemberId,
                responsibleProfessionalId: source.responsibleProfessionalId,
                description,
                createdAt: now,
                updatedAt: now,
            },
        });
        this.setVariableId('record', key, id);
    }
);

Then(
    'searching the records of patient {string} for {string} should return only {string}',
    async function (this: Context, patientKey: string, term: string, description: string) {
        const response = await this.agent
            .get('/api/v1/records')
            .query({patientId: this.getVariableId('patient', patientKey), term, limit: 10});

        chai.expect(response.status, JSON.stringify(response.body)).to.equal(200);
        chai.expect(response.body.totalCount).to.equal(1);
        chai.expect(response.body.data[0].description).to.equal(description);
    }
);
