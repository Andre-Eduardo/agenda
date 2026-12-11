import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {currentSessionId} from '@application/auth/services/manage-sessions.service';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {EventDispatcher} from '@domain/event';
import {UserRepository} from '@domain/user/user.repository';

@Injectable()
export class SignOutService implements ApplicationService {
    constructor(
        private readonly userRepository: UserRepository,
        private readonly sessions: UserSessionRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor}: Command): Promise<void> {
        const user = await this.userRepository.findById(actor.userId);

        if (user === null) {
            throw new ResourceNotFoundException('User not found.', actor.userId.toString());
        }

        await this.sessions.revoke({id: currentSessionId(actor), userId: actor.userId}, 'SIGN_OUT');
        user.signOut();

        this.eventDispatcher.dispatch(actor, user);
    }
}
