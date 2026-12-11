import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {UpdateUserDto, UserDto} from '@application/user/dtos';
import {
    AccessDeniedException,
    AccessDeniedReason,
    PreconditionException,
    ResourceNotFoundException,
} from '@domain/@shared/exceptions';
import {Transactional} from '@domain/@shared/repository';
import {EventDispatcher} from '@domain/event';
import {DuplicateEmailException, DuplicateUsernameException} from '@domain/user/user.exceptions';
import {UserRepository} from '@domain/user/user.repository';

@Injectable()
export class UpdateUserService implements ApplicationService<UpdateUserDto, UserDto> {
    constructor(
        private readonly userRepository: UserRepository,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    @Transactional()
    async execute({actor, payload: {currentPassword, ...payload}}: Command<UpdateUserDto>): Promise<UserDto> {
        await this.userRepository.lockForAuthChange(payload.id);
        const user = await this.userRepository.findById(payload.id);

        if (user === null) {
            throw new ResourceNotFoundException('User not found.', payload.id.toString());
        }

        if (!(await user.password.verify(currentPassword))) {
            throw new AccessDeniedException('Incorrect password.', AccessDeniedReason.BAD_CREDENTIALS);
        }

        user.change(payload);

        try {
            await this.userRepository.save(user);
        } catch (error) {
            if (error instanceof DuplicateUsernameException) {
                throw new PreconditionException('Cannot update the user with a username already in use.');
            }

            if (error instanceof DuplicateEmailException) {
                throw new PreconditionException('Cannot update the user with an email already in use.');
            }

            throw error;
        }

        this.eventDispatcher.dispatch(actor, user);

        return new UserDto(user);
    }
}
