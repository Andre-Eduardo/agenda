import {Injectable} from '@nestjs/common';
import {UserSessionDto} from '@application/auth/dtos';
import type {Actor} from '@domain/@shared/actor';
import {UnauthenticatedException} from '@domain/@shared/exceptions';
import type {UserSessionId} from '@domain/auth/entities/user-session';
import {UserSessionRepository} from '@domain/auth/user-session.repository';

export function currentSessionId(actor: Actor): UserSessionId {
    if (actor.sessionId === undefined) throw new UnauthenticatedException('Session not found.');

    return actor.sessionId;
}

@Injectable()
export class ManageSessionsService {
    constructor(private readonly sessions: UserSessionRepository) {}

    async list(actor: Actor): Promise<UserSessionDto[]> {
        const current = currentSessionId(actor);
        const sessions = await this.sessions.listActive(actor.userId);

        return sessions.map((session) => new UserSessionDto(session, current));
    }

    async end(actor: Actor, id: UserSessionId): Promise<boolean> {
        const current = currentSessionId(actor);

        await this.sessions.revoke({id, userId: actor.userId}, 'ENDED_BY_USER');

        return current.equals(id);
    }
}
