import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import type {PatientFormMeasurement} from '@domain/form-field-index/form-field-index.repository';

@ApiSchema({name: 'PatientFormMeasurementPoint'})
export class PatientFormMeasurementPointDto {
    @ApiProperty({format: 'uuid'})
    patientFormId: string;

    @ApiProperty({format: 'uuid'})
    templateId: string;

    @ApiProperty({example: 'Avaliação Fisioterapêutica Inicial'})
    templateName: string;

    @ApiProperty({format: 'date-time'})
    completedAt: string;

    @ApiProperty()
    value: number;

    constructor(measurement: PatientFormMeasurement) {
        this.patientFormId = measurement.patientFormId;
        this.templateId = measurement.templateId;
        this.templateName = measurement.templateName;
        this.completedAt = measurement.completedAt.toISOString();
        this.value = measurement.value;
    }
}

@ApiSchema({name: 'PatientFormMeasurementSeries'})
export class PatientFormMeasurementSeriesDto {
    @ApiProperty({
        example: 'adm.ombro_flexao_d',
        description: 'Indexed field id. Structured fields use "<field>.<key>" (ex.: adm.joelho_flexao_d).',
    })
    fieldId: string;

    @ApiProperty({example: 'Ombro — Flexão D'})
    label: string;

    @ApiProperty({type: [PatientFormMeasurementPointDto], description: 'Oldest first'})
    points: PatientFormMeasurementPointDto[];

    constructor(fieldId: string, label: string, points: PatientFormMeasurementPointDto[]) {
        this.fieldId = fieldId;
        this.label = label;
        this.points = points;
    }
}
