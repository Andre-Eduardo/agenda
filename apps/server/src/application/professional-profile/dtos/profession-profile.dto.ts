import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {ClinicalDocumentType} from '@domain/clinical-document/entities';
import {
    CouncilKind,
    ProfessionKind,
    type ProfessionProfile,
    type RecordKindOption,
    type RecordSectionDefinition,
    type RecordSectionField,
    type RegistrationFormat,
    type ScheduleDefaults,
    type SeriesDefaults,
} from '@domain/professional-profile/entities';
import {ConductTag, EvolutionTemplateType, RecordKind} from '@domain/record/entities';

const RECORD_SECTION_FIELDS: RecordSectionField[] = ['subjective', 'objective', 'assessment', 'plan'];

@ApiSchema({name: 'ProfessionRecordSection'})
export class ProfessionRecordSectionDto {
    @ApiProperty({enum: RECORD_SECTION_FIELDS, enumName: 'RecordSectionField', description: 'Record field'})
    field: RecordSectionField;

    @ApiProperty({description: 'Short letter shown next to the field', example: 's'})
    letter: string;

    @ApiProperty({example: 'Subjetivo'})
    title: string;

    @ApiProperty({example: 'O que o paciente diz.'})
    hint: string;

    @ApiProperty()
    placeholder: string;

    constructor(section: RecordSectionDefinition) {
        this.field = section.field;
        this.letter = section.letter;
        this.title = section.title;
        this.hint = section.hint;
        this.placeholder = section.placeholder;
    }
}

@ApiSchema({name: 'ProfessionRecordKind'})
export class ProfessionRecordKindDto {
    @ApiProperty({enum: RecordKind, enumName: 'RecordKind'})
    kind: RecordKind;

    @ApiProperty({example: 'Anamnese'})
    label: string;

    constructor(option: RecordKindOption) {
        this.kind = option.kind;
        this.label = option.label;
    }
}

@ApiSchema({name: 'ProfessionRegistrationFormat'})
export class ProfessionRegistrationFormatDto {
    @ApiProperty({description: 'Regular expression (source) for the registration number'})
    pattern: string;

    @ApiProperty({example: '123456'})
    example: string;

    constructor(format: RegistrationFormat) {
        this.pattern = format.pattern;
        this.example = format.example;
    }
}

@ApiSchema({name: 'ProfessionSeriesDefaults'})
export class ProfessionSeriesDefaultsDto {
    @ApiProperty({example: 10})
    sessions: number;

    @ApiProperty({example: 7})
    intervalDays: number;

    constructor(defaults: SeriesDefaults) {
        this.sessions = defaults.sessions;
        this.intervalDays = defaults.intervalDays;
    }
}

@ApiSchema({name: 'ProfessionScheduleDefaults'})
export class ProfessionScheduleDefaultsDto {
    @ApiProperty({example: 50})
    durationMinutes: number;

    @ApiProperty({type: ProfessionSeriesDefaultsDto, nullable: true})
    seriesDefaults: ProfessionSeriesDefaultsDto | null;

    constructor(defaults: ScheduleDefaults) {
        this.durationMinutes = defaults.durationMinutes;
        this.seriesDefaults =
            defaults.seriesDefaults === null ? null : new ProfessionSeriesDefaultsDto(defaults.seriesDefaults);
    }
}

@ApiSchema({name: 'ProfessionProfile'})
export class ProfessionProfileDto {
    @ApiProperty({enum: ProfessionKind, enumName: 'ProfessionKind'})
    kind: ProfessionKind;

    @ApiProperty({description: 'Version of the profile definition', example: 1})
    version: number;

    @ApiProperty({example: 'Fisioterapia'})
    label: string;

    @ApiProperty({enum: CouncilKind, enumName: 'CouncilKind', nullable: true})
    council: CouncilKind | null;

    @ApiProperty({type: ProfessionRegistrationFormatDto, nullable: true})
    registrationFormat: ProfessionRegistrationFormatDto | null;

    @ApiProperty({enum: EvolutionTemplateType, enumName: 'EvolutionTemplateType'})
    recordTemplate: EvolutionTemplateType;

    @ApiProperty({example: 'Evolução fisioterapêutica'})
    recordTitle: string;

    @ApiProperty({type: [ProfessionRecordSectionDto]})
    recordSections: ProfessionRecordSectionDto[];

    @ApiProperty({
        type: [ProfessionRecordKindDto],
        description: 'Record kinds of the profession (CFP kinds for psychology). Empty: use attendance type.',
    })
    recordKinds: ProfessionRecordKindDto[];

    @ApiProperty({enum: ConductTag, enumName: 'ConductTag', isArray: true})
    conductTags: ConductTag[];

    @ApiProperty({type: [String], description: 'Suggested form template codes'})
    suggestedForms: string[];

    @ApiProperty({enum: ClinicalDocumentType, isArray: true})
    documentTypes: ClinicalDocumentType[];

    @ApiProperty({description: 'Records of this profession are confidential by default'})
    confidentialByDefault: boolean;

    @ApiProperty({
        type: String,
        nullable: true,
        description: 'How a confidential record is shown to whoever cannot read it',
        example: 'Sessão de psicologia',
    })
    confidentialRecordLabel: string | null;

    @ApiProperty({type: ProfessionScheduleDefaultsDto})
    scheduleDefaults: ProfessionScheduleDefaultsDto;

    constructor(profile: ProfessionProfile) {
        this.kind = profile.kind;
        this.version = profile.version;
        this.label = profile.label;
        this.council = profile.council;
        this.registrationFormat =
            profile.registrationFormat === null
                ? null
                : new ProfessionRegistrationFormatDto(profile.registrationFormat);
        this.recordTemplate = profile.recordTemplate;
        this.recordTitle = profile.recordTitle;
        this.recordSections = profile.recordSections.map((s) => new ProfessionRecordSectionDto(s));
        this.recordKinds = profile.recordKinds.map((option) => new ProfessionRecordKindDto(option));
        this.conductTags = [...profile.conductTags];
        this.suggestedForms = [...profile.suggestedForms];
        this.documentTypes = [...profile.documentTypes];
        this.confidentialByDefault = profile.confidentialByDefault;
        this.confidentialRecordLabel = profile.confidentialRecordLabel;
        this.scheduleDefaults = new ProfessionScheduleDefaultsDto(profile.scheduleDefaults);
    }
}
