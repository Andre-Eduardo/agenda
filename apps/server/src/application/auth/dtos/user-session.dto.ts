import {ApiProperty, ApiSchema} from '@nestjs/swagger';
import type {UserSession, UserSessionId} from '@domain/auth/entities/user-session';

@ApiSchema({name: 'UserSession'})
export class UserSessionDto {
    @ApiProperty({format: 'uuid'}) readonly id: string;
    @ApiProperty({format: 'date-time'}) readonly createdAt: string;
    @ApiProperty({format: 'date-time'}) readonly lastUsedAt: string;
    @ApiProperty({format: 'date-time'}) readonly expiresAt: string;
    @ApiProperty() readonly ip: string;
    @ApiProperty({type: String, nullable: true}) readonly userAgent: string | null;
    @ApiProperty() readonly current: boolean;

    constructor({props}: UserSession, currentSessionId: UserSessionId) {
        this.id = props.id.toString();
        this.createdAt = props.createdAt.toISOString();
        this.lastUsedAt = props.lastUsedAt.toISOString();
        this.expiresAt = props.expiresAt.toISOString();
        this.ip = props.ip;
        this.userAgent = props.userAgent;
        this.current = props.id.equals(currentSessionId);
    }
}
