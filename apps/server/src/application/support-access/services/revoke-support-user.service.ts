import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {GlobalRole} from '@domain/auth';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {EventDispatcher} from '@domain/event';
import type {UserId} from '@domain/user/entities';
import {UserRepository} from '@domain/user/user.repository';

export type RevokeSupportUserInput = {id: UserId};

/** Revoga o papel de suporte e as sessões abertas da conta. */
@Injectable()
export class RevokeSupportUserService implements ApplicationService<RevokeSupportUserInput> {
    constructor(
        private readonly userRepository: UserRepository,
        private readonly sessions: UserSessionRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<RevokeSupportUserInput>): Promise<void> {
        await this.userRepository.lockForAuthChange(payload.id);
        const user = await this.userRepository.findById(payload.id);

        if (user === null || user.globalRole !== GlobalRole.SUPPORT) {
            throw new ResourceNotFoundException('user.not_found', payload.id.toString());
        }

        user.revokeSupport();
        await this.userRepository.save(user);
        await this.sessions.revoke({userId: user.id}, 'USER_DISABLED');
        this.eventDispatcher.dispatch(actor, user);
    }
}
