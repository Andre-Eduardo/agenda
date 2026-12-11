import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {
    BODY_REGIONS,
    GONIOMETRY_PRESETS,
    MUSCLE_GROUP_PRESETS,
    PAIN_TYPES,
    SPECIAL_TEST_PRESETS,
} from '@domain/form-template/catalog';

@ApiSchema({name: 'GoniometryMovementPreset'})
export class GoniometryMovementPresetDto {
    @ApiProperty({example: 'flexao'})
    id: string;

    @ApiProperty({example: 'Flexão'})
    label: string;

    @ApiProperty({example: 180, description: 'Normal active range in degrees'})
    reference: number;

    constructor(movement: {id: string; label: string; reference: number}) {
        this.id = movement.id;
        this.label = movement.label;
        this.reference = movement.reference;
    }
}

@ApiSchema({name: 'GoniometryJointPreset'})
export class GoniometryJointPresetDto {
    @ApiProperty({example: 'ombro'})
    id: string;

    @ApiProperty({example: 'Ombro'})
    label: string;

    @ApiProperty({description: 'Whether the joint is measured on each side'})
    bilateral: boolean;

    @ApiProperty({type: [GoniometryMovementPresetDto]})
    movements: GoniometryMovementPresetDto[];

    constructor(joint: (typeof GONIOMETRY_PRESETS)[number]) {
        this.id = joint.id;
        this.label = joint.label;
        this.bilateral = joint.bilateral;
        this.movements = joint.movements.map((movement) => new GoniometryMovementPresetDto(movement));
    }
}

@ApiSchema({name: 'PhysiotherapyOption'})
export class PhysiotherapyOptionDto {
    @ApiProperty()
    id: string;

    @ApiProperty()
    label: string;

    constructor(option: {id: string; label: string}) {
        this.id = option.id;
        this.label = option.label;
    }
}

@ApiSchema({name: 'SpecialTestRegionPreset'})
export class SpecialTestRegionPresetDto {
    @ApiProperty({example: 'joelho'})
    region: string;

    @ApiProperty({example: 'Joelho'})
    label: string;

    @ApiProperty({type: [String], example: ['Lachman', 'McMurray']})
    tests: string[];

    constructor(preset: (typeof SPECIAL_TEST_PRESETS)[number]) {
        this.region = preset.region;
        this.label = preset.label;
        this.tests = [...preset.tests];
    }
}

@ApiSchema({name: 'BodyRegion'})
export class BodyRegionDto {
    @ApiProperty({example: 'joelho_d'})
    id: string;

    @ApiProperty({example: 'Joelho direito'})
    label: string;

    @ApiProperty({enum: ['front', 'back'], enumName: 'BodyView'})
    view: 'front' | 'back';

    constructor(region: (typeof BODY_REGIONS)[number]) {
        this.id = region.id;
        this.label = region.label;
        this.view = region.view;
    }
}

/** Presets dos campos estruturados da fisioterapia (F20), para a tela montar as linhas. */
@ApiSchema({name: 'PhysiotherapyPresets'})
export class PhysiotherapyPresetsDto {
    @ApiProperty({type: [GoniometryJointPresetDto]})
    goniometry: GoniometryJointPresetDto[];

    @ApiProperty({type: [PhysiotherapyOptionDto]})
    muscleGroups: PhysiotherapyOptionDto[];

    @ApiProperty({type: [SpecialTestRegionPresetDto]})
    specialTests: SpecialTestRegionPresetDto[];

    @ApiProperty({type: [BodyRegionDto]})
    bodyRegions: BodyRegionDto[];

    @ApiProperty({type: [PhysiotherapyOptionDto]})
    painTypes: PhysiotherapyOptionDto[];

    constructor() {
        this.goniometry = GONIOMETRY_PRESETS.map((joint) => new GoniometryJointPresetDto(joint));
        this.muscleGroups = MUSCLE_GROUP_PRESETS.map((group) => new PhysiotherapyOptionDto(group));
        this.specialTests = SPECIAL_TEST_PRESETS.map((preset) => new SpecialTestRegionPresetDto(preset));
        this.bodyRegions = BODY_REGIONS.map((region) => new BodyRegionDto(region));
        this.painTypes = PAIN_TYPES.map((type) => new PhysiotherapyOptionDto(type));
    }
}
