import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {ChangeUserPasswordDto} from '@application/user/dtos';
import {AccessDeniedException, AccessDeniedReason, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {UserSessionRepository} from '@domain/auth/user-session.repository';
import {EventDispatcher} from '@domain/event';
import {UserRepository} from '@domain/user/user.repository';

@Injectable()
export class ChangeUserPasswordService implements ApplicationService<ChangeUserPasswordDto> {
    constructor(
        private readonly userRepository: UserRepository,
        private readonly sessions: UserSessionRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    @Transactional()
    async execute({actor, payload}: Command<ChangeUserPasswordDto>): Promise<void> {
        const {oldPassword, newPassword} = payload;

        await this.userRepository.lockForAuthChange(actor.userId);
        const user = await this.userRepository.findById(actor.userId);

        if (user === null) {
            throw new ResourceNotFoundException('User not found.', actor.userId.toString());
        }

        if (!(await user.password.verify(oldPassword))) {
            throw new AccessDeniedException('Incorrect password.', AccessDeniedReason.BAD_CREDENTIALS);
        }

        await user.changePassword(newPassword);

        await this.userRepository.save(user);
        await this.sessions.revoke({userId: user.id}, 'PASSWORD_CHANGED');

        this.eventDispatcher.dispatch(actor, user);
    }
}
