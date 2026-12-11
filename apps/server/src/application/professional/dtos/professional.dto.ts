import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {EntityDto} from '@application/@shared/dto';
import {ProfessionProfileDto} from '@application/professional-profile/dtos';
import {AiSpecialtyGroup} from '@domain/form-template/entities';
import {CouncilKind, getProfessionProfile, ProfessionKind} from '@domain/professional-profile/entities';
import type {Professional} from '@domain/professional/entities';

@ApiSchema({name: 'Professional'})
export class ProfessionalDto extends EntityDto {
    @ApiProperty({
        format: 'uuid',
        description: 'The clinic member that owns this professional record',
    })
    clinicMemberId: string;

    @ApiProperty({type: String, nullable: true, description: 'Professional registration number (CRM, CRP, etc.)'})
    registrationNumber: string | null;

    @ApiProperty({type: String, nullable: true, description: 'Free-form specialty', example: 'Cardiology'})
    specialty: string | null;

    @ApiProperty({
        enum: AiSpecialtyGroup,
        nullable: true,
        description: 'Normalized specialty group',
    })
    specialtyNormalized: AiSpecialtyGroup | null;

    @ApiProperty({
        type: String,
        format: 'uuid',
        nullable: true,
        description: 'Room used by default when scheduling with this professional',
    })
    defaultRoomId: string | null;

    @ApiProperty({enum: ProfessionKind, enumName: 'ProfessionKind', description: 'Profession that defines the profile'})
    professionKind: ProfessionKind;

    @ApiProperty({enum: CouncilKind, enumName: 'CouncilKind', nullable: true, description: 'Professional council'})
    council: CouncilKind | null;

    @ApiProperty({type: String, nullable: true, description: 'State (UF) of the regional council', example: 'SP'})
    councilState: string | null;

    @ApiProperty({type: ProfessionProfileDto, description: 'Profile of the profession (labels, documents, defaults)'})
    professionProfile: ProfessionProfileDto;

    constructor(professional: Professional) {
        super(professional);
        this.clinicMemberId = professional.clinicMemberId.toString();
        this.registrationNumber = professional.registrationNumber;
        this.specialty = professional.specialty;
        this.specialtyNormalized = professional.specialtyNormalized;
        this.defaultRoomId = professional.defaultRoomId?.toString() ?? null;
        this.professionKind = professional.professionKind;
        this.council = professional.council;
        this.councilState = professional.councilState;
        this.professionProfile = new ProfessionProfileDto(getProfessionProfile(professional.professionKind));
    }
}
