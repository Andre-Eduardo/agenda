import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';
import {email, password, username} from '@application/@shared/validation/schemas';
import {ClinicMemberRole} from '@domain/clinic-member/entities';
import {ClinicMemberDto} from './clinic-member.dto';

const createClinicMemberAccountSchema = z.object({
    name: z.string().min(1).openapi({example: 'Maria Silva'}),
    username,
    email,
    /** Legacy caller-supplied password. Omit to generate a first-access link. */
    password: password.optional(),
    roles: z.array(z.nativeEnum(ClinicMemberRole)).min(1),
    displayName: z.string().nullish(),
    color: z.string().nullish(),
    /** Same meaning as in POST /clinic-members/invite. */
    acceptExtraCharge: z.boolean().default(false),
});

export class CreateClinicMemberAccountDto extends createZodDto(createClinicMemberAccountSchema) {}

@ApiSchema({name: 'CreatedClinicMemberAccount'})
export class CreatedClinicMemberAccountDto extends ClinicMemberDto {
    @ApiProperty({type: String, format: 'uri', nullable: true, description: 'Single-use first-access link'})
    activationUrl: string | null = null;
}
