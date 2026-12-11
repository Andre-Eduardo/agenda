import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {type ClinicMember, ClinicMemberRole} from '@domain/clinic-member/entities';

/** Entrada da lista de colegas: só o necessário para escolher alguém (nome e papéis). */
@ApiSchema({name: 'ClinicMemberDirectoryEntry'})
export class ClinicMemberDirectoryEntryDto {
    @ApiProperty({format: 'uuid'})
    id: string;

    @ApiProperty({type: String, nullable: true, example: 'Dra. Ana Souza'})
    displayName: string | null;

    @ApiProperty({enum: ClinicMemberRole, isArray: true})
    roles: ClinicMemberRole[];

    constructor(member: ClinicMember) {
        this.id = member.id.toString();
        this.displayName = member.displayName;
        this.roles = [...member.roles];
    }
}
