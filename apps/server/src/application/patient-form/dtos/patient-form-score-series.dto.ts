import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import type {PatientForm} from '@domain/patient-form/entities';

export type ScoreRange = {min: number; max: number; classification: string};

@ApiSchema({name: 'PatientFormScoreRange'})
export class PatientFormScoreRangeDto {
    @ApiProperty()
    min: number;

    @ApiProperty()
    max: number;

    @ApiProperty({example: 'Moderada'})
    classification: string;

    constructor(range: ScoreRange) {
        this.min = range.min;
        this.max = range.max;
        this.classification = range.classification;
    }
}

@ApiSchema({name: 'PatientFormScorePoint'})
export class PatientFormScorePointDto {
    @ApiProperty({format: 'uuid'})
    patientFormId: string;

    @ApiProperty({format: 'date-time'})
    completedAt: string;

    @ApiProperty()
    totalScore: number;

    @ApiProperty({type: String, nullable: true})
    classification: string | null;

    @ApiProperty({type: [String], description: 'Clinical flags raised by the answers (ex.: RISCO_SUICIDA)'})
    flags: string[];

    constructor(form: PatientForm, completedAt: Date, totalScore: number) {
        this.patientFormId = form.id.toString();
        this.completedAt = completedAt.toISOString();
        this.totalScore = totalScore;
        this.classification = form.computedJson?.classification ?? null;
        this.flags = form.computedJson?.flags ?? [];
    }
}

@ApiSchema({name: 'PatientFormScoreSeries'})
export class PatientFormScoreSeriesDto {
    @ApiProperty({format: 'uuid'})
    templateId: string;

    @ApiProperty({example: 'PHQ-9 — Questionário de saúde do paciente'})
    templateName: string;

    @ApiProperty({type: String, nullable: true, description: 'Label of the scoring rule'})
    scoreLabel: string | null;

    @ApiProperty({type: [PatientFormScoreRangeDto], description: 'Classification bands, from the latest version'})
    ranges: PatientFormScoreRangeDto[];

    @ApiProperty({type: [PatientFormScorePointDto], description: 'Completed applications, oldest first'})
    points: PatientFormScorePointDto[];

    constructor(props: {
        templateId: string;
        templateName: string;
        scoreLabel: string | null;
        ranges: ScoreRange[];
        points: PatientFormScorePointDto[];
    }) {
        this.templateId = props.templateId;
        this.templateName = props.templateName;
        this.scoreLabel = props.scoreLabel;
        this.ranges = props.ranges.map((range) => new PatientFormScoreRangeDto(range));
        this.points = props.points;
    }
}
