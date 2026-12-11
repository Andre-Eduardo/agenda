import {Injectable} from '@nestjs/common';
import {z} from 'zod';
import type {AgentTool, ToolContext} from '@application/agent/interfaces';
import {AGENT_TOOL_TOKEN} from '@application/agent/interfaces';
import type {RecordView} from '@application/agent/mappers/record-view.mapper';
import {toRecordView} from '@application/agent/mappers/record-view.mapper';
import {RecordId} from '@domain/record/entities';
import {RecordRepository} from '@domain/record/record.repository';

const schema = z.object({
    recordId: z.string().uuid().describe('UUID of the clinical record.'),
});

type Input = z.infer<typeof schema>;
type Output = {record: RecordView | null};

@Injectable()
export class GetRecordTool implements AgentTool<Input, Output> {
    readonly name = 'get_record';
    readonly description = 'Retrieve a single clinical record by its ID.';
    readonly domain = 'record' as const;
    readonly inputSchema = schema;

    constructor(private readonly recordRepository: RecordRepository) {}

    async execute(input: Input, context: ToolContext): Promise<Output> {
        const record = await this.recordRepository.findById(RecordId.from(input.recordId));
        const clinicId = context.clinicId ?? context.actor.clinicId;

        // Outra clínica ou registro sigiloso (F22): para a IA, o registro não existe.
        if (record === null || !record.clinicId.equals(clinicId) || record.isAuthorOnly()) return {record: null};

        return {record: toRecordView(record)};
    }
}

export const GetRecordToolProvider = {
    provide: AGENT_TOOL_TOKEN,
    useClass: GetRecordTool,
};
