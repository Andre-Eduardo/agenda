import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {PatientFormScorePointDto, PatientFormScoreSeriesDto} from '@application/patient-form/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {FormTemplateVersionRepository} from '@domain/form-template-version/form-template-version.repository';
import {FormTemplateId} from '@domain/form-template/entities';
import {FormTemplateRepository} from '@domain/form-template/form-template.repository';
import {FormResponseStatus} from '@domain/patient-form/entities';
import {PatientFormRepository} from '@domain/patient-form/patient-form.repository';
import {PatientId} from '@domain/patient/entities';

export type GetPatientFormScoresDto = {patientId: PatientId; templateId: FormTemplateId};

/** Limite de aplicações por série: suficiente para anos de acompanhamento semanal. */
const MAX_POINTS = 500;

/**
 * Série temporal da pontuação de um formulário com escore (EVA, PHQ-9...) para um paciente,
 * com as faixas de classificação do template para desenhar ao fundo do gráfico (F16).
 */
@Injectable()
export class GetPatientFormScoresService implements ApplicationService<
    GetPatientFormScoresDto,
    PatientFormScoreSeriesDto
> {
    constructor(
        private readonly patientFormRepository: PatientFormRepository,
        private readonly formTemplateRepository: FormTemplateRepository,
        private readonly formTemplateVersionRepository: FormTemplateVersionRepository
    ) {}

    async execute({actor, payload}: Command<GetPatientFormScoresDto>): Promise<PatientFormScoreSeriesDto> {
        const template = await this.formTemplateRepository.findById(payload.templateId);

        if (template === null || (template.clinicId !== null && !template.clinicId.equals(actor.clinicId))) {
            throw new ResourceNotFoundException('Form template not found.', payload.templateId.toString());
        }

        const forms = await this.patientFormRepository.search(
            {limit: MAX_POINTS, sort: [{key: 'completedAt', direction: 'asc'}]},
            {
                clinicId: actor.clinicId ?? undefined,
                patientId: payload.patientId,
                templateId: payload.templateId,
                status: FormResponseStatus.COMPLETED,
            }
        );

        const version = await this.formTemplateVersionRepository.findLatestPublished(template.id);
        const rule = version?.definitionJson.scoring?.rules?.[0] ?? null;

        const points: PatientFormScorePointDto[] = [];

        for (const form of forms.data) {
            const totalScore = form.computedJson?.totalScore;

            if (form.completedAt === null || typeof totalScore !== 'number') continue;

            points.push(new PatientFormScorePointDto(form, form.completedAt, totalScore));
        }

        return new PatientFormScoreSeriesDto({
            templateId: template.id.toString(),
            templateName: template.name,
            scoreLabel: rule?.label ?? null,
            ranges: (rule?.ranges ?? []).map(({min, max, classification}) => ({min, max, classification})),
            points,
        });
    }
}
