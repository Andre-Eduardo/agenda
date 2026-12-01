import {mock} from 'jest-mock-extended';
import {CreateClinicMemberService} from '@application/clinic-member/services/create-clinic-member.service';
import type {Actor} from '@domain/@shared/actor';
import {AccessDeniedException, PreconditionException} from '@domain/@shared/exceptions';
import type {AtomicExecutor} from '@domain/@shared/repository';
import {Email} from '@domain/@shared/value-objects';
import {GlobalRole} from '@domain/auth';
import type {ClinicLicenseRepository} from '@domain/clinic-license/clinic-license.repository';
import {ClinicLicense} from '@domain/clinic-license/entities';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMember, ClinicMemberId, ClinicMemberRole} from '@domain/clinic-member/entities';
import {ClinicRepository} from '@domain/clinic/clinic.repository';
import {Clinic, ClinicAccountType} from '@domain/clinic/entities';
import {EventDispatcher} from '@domain/event';
import {UserId} from '@domain/user/entities';
import {fakeUser} from '@domain/user/entities/__tests__/fake-user';
import type {UserRepository} from '@domain/user/user.repository';

function setup(accountType = ClinicAccountType.CLINIC) {
    const creatorId = UserId.generate();
    const clinic = Clinic.create({name: 'Clinic', createdByUserId: creatorId, accountType});
    const actor: Actor = {
        userId: creatorId,
        clinicId: clinic.id,
        clinicMemberId: ClinicMemberId.generate(),
        ip: '127.0.0.1',
    };
    const memberRepository = mock<ClinicMemberRepository>();
    const clinicRepository = mock<ClinicRepository>();
    const dispatcher = mock<EventDispatcher>();
    const licenseRepository = mock<ClinicLicenseRepository>();
    const atomicExecutor = mock<AtomicExecutor>();

    atomicExecutor.runAtomically.mockImplementation((callback) => callback());
    clinicRepository.findById.mockResolvedValue(clinic);
    memberRepository.findByClinicId.mockResolvedValue([]);
    licenseRepository.findByClinicId.mockResolvedValue(null);
    const userRepository = mock<UserRepository>();

    userRepository.findById.mockImplementation((id) => Promise.resolve(fakeUser({id})));

    const service = new CreateClinicMemberService(
        memberRepository,
        clinicRepository,
        licenseRepository,
        userRepository,
        dispatcher
    );

    Object.assign(service, {atomicExecutor});

    return {actor, clinic, memberRepository, clinicRepository, licenseRepository, userRepository, dispatcher, service};
}

function managerOf(clinic: Clinic, actor: Actor, others: ClinicMember[] = []) {
    const manager = ClinicMember.create({
        clinicId: clinic.id,
        userId: actor.userId,
        roles: [ClinicMemberRole.OWNER, ClinicMemberRole.PROFESSIONAL],
        isActive: true,
    });

    manager.id = actor.clinicMemberId;

    return {manager, members: [manager, ...others]};
}

function professionalPayload(clinic: Clinic, acceptExtraCharge = false) {
    return {
        clinicId: clinic.id.toString(),
        userId: UserId.generate().toString(),
        roles: [ClinicMemberRole.PROFESSIONAL],
        acceptExtraCharge,
    };
}

describe('clinic member creation authorization', () => {
    it('allows only the clinic creator to claim the first membership for themselves', async () => {
        const {actor, clinic, memberRepository, service} = setup();
        const payload = {
            clinicId: clinic.id.toString(),
            userId: actor.userId.toString(),
            roles: [ClinicMemberRole.OWNER],
        };

        await expect(service.execute({actor, payload})).resolves.toMatchObject({clinicId: clinic.id.toString()});
        expect(memberRepository.save).toHaveBeenCalledTimes(1);
    });

    it('denies another user attempting to claim an unowned clinic', async () => {
        const {actor, clinic, memberRepository, service} = setup();

        actor.userId = UserId.generate();
        const payload = {
            clinicId: clinic.id.toString(),
            userId: actor.userId.toString(),
            roles: [ClinicMemberRole.OWNER],
        };

        await expect(service.execute({actor, payload})).rejects.toThrow(AccessDeniedException);
        expect(memberRepository.save).not.toHaveBeenCalled();
    });

    it('denies a non-manager from inviting another member', async () => {
        const {actor, clinic, memberRepository, service} = setup();
        const current = ClinicMember.create({
            clinicId: clinic.id,
            userId: actor.userId,
            roles: [ClinicMemberRole.PROFESSIONAL],
            isActive: true,
        });

        current.id = actor.clinicMemberId;
        memberRepository.findByClinicId.mockResolvedValue([current]);
        memberRepository.findById.mockResolvedValue(current);
        const payload = {
            clinicId: clinic.id.toString(),
            userId: UserId.generate().toString(),
            roles: [ClinicMemberRole.VIEWER],
        };

        await expect(service.execute({actor, payload})).rejects.toThrow(AccessDeniedException);
        expect(memberRepository.save).not.toHaveBeenCalled();
    });

    it('links a matching account by email without modifying the global user', async () => {
        const {actor, clinic, memberRepository, service, userRepository} = setup();
        const {manager, members} = managerOf(clinic, actor);
        const user = fakeUser({globalRole: GlobalRole.OWNER});
        const email = Email.create('john_doe@example.com');

        memberRepository.findByClinicId.mockResolvedValue(members);
        memberRepository.findById.mockResolvedValue(manager);
        userRepository.findByEmail.mockResolvedValue(user);

        const payload = {
            clinicId: clinic.id.toString(),
            email,
            roles: [ClinicMemberRole.SECRETARY],
            acceptExtraCharge: false,
        };

        await expect(service.execute({actor, payload})).resolves.toMatchObject({
            userId: user.id.toString(),
            displayName: user.name,
        });
        expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('rejects linking an account already in the clinic', async () => {
        const {actor, clinic, memberRepository, service, userRepository} = setup();
        const {manager, members} = managerOf(clinic, actor);

        memberRepository.findByClinicId.mockResolvedValue(members);
        memberRepository.findById.mockResolvedValue(manager);
        userRepository.findByEmail.mockResolvedValue(fakeUser({id: actor.userId}));

        const payload = {
            clinicId: clinic.id.toString(),
            email: Email.create('john_doe@example.com'),
            roles: [ClinicMemberRole.SECRETARY],
            acceptExtraCharge: false,
        };

        await expect(service.execute({actor, payload})).rejects.toThrow('clinic_team.already_member');
        expect(memberRepository.save).not.toHaveBeenCalled();
    });

    it('rejects an admin trying to grant the owner role', async () => {
        const {actor, clinic, memberRepository, service, userRepository} = setup();
        const manager = ClinicMember.create({
            clinicId: clinic.id,
            userId: actor.userId,
            roles: [ClinicMemberRole.ADMIN],
            isActive: true,
        });

        actor.clinicMemberId = manager.id;
        memberRepository.findByClinicId.mockResolvedValue([manager]);
        memberRepository.findById.mockResolvedValue(manager);

        const payload = {...professionalPayload(clinic), roles: [ClinicMemberRole.OWNER]};

        await expect(service.execute({actor, payload})).rejects.toThrow('clinic_team.owner_role_forbidden');
        expect(userRepository.findById).not.toHaveBeenCalled();
        expect(memberRepository.save).not.toHaveBeenCalled();
    });

    describe('professional seats', () => {
        // oxlint-disable-next-line typescript/no-redundant-type-constituents -- false positive: test files sit outside tsconfig, so the type-aware linter cannot resolve ClinicLicense
        function setupWithManager(license: ClinicLicense | null) {
            const context = setup();
            const {manager, members} = managerOf(context.clinic, context.actor);

            context.memberRepository.findByClinicId.mockResolvedValue(members);
            context.memberRepository.findById.mockResolvedValue(manager);
            context.licenseRepository.findByClinicId.mockResolvedValue(license);

            return context;
        }

        it('does not count staff that does not attend patients', async () => {
            const {actor, clinic, memberRepository, licenseRepository, service} = setupWithManager(null);
            const payload = {
                clinicId: clinic.id.toString(),
                userId: UserId.generate().toString(),
                roles: [ClinicMemberRole.SECRETARY],
            };

            await service.execute({actor, payload});

            expect(licenseRepository.findByClinicId).not.toHaveBeenCalled();
            expect(memberRepository.save).toHaveBeenCalledTimes(1);
        });

        it('blocks a professional above the base system limit', async () => {
            const {actor, clinic, memberRepository, service} = setupWithManager(null);

            await expect(service.execute({actor, payload: professionalPayload(clinic, true)})).rejects.toThrow(
                /clinic_license\.seat_limit_reached/
            );
            expect(memberRepository.save).not.toHaveBeenCalled();
        });

        it('adds a professional within the plan without touching the license', async () => {
            const license = ClinicLicense.create({
                clinicId: setup().clinic.id,
                includedProfessionals: 2,
                maxProfessionals: 2,
            });
            const {actor, clinic, memberRepository, licenseRepository, service} = setupWithManager(license);

            license.clinicId = clinic.id;
            await service.execute({actor, payload: professionalPayload(clinic)});

            expect(memberRepository.save).toHaveBeenCalledTimes(1);
            expect(licenseRepository.save).not.toHaveBeenCalled();
        });

        it('asks for the extra charge and records it once accepted', async () => {
            const clinicId = setup().clinic.id;
            const license = ClinicLicense.create({clinicId, includedProfessionals: 1, maxProfessionals: 5});
            const {actor, clinic, memberRepository, licenseRepository, dispatcher, service} = setupWithManager(license);

            await expect(service.execute({actor, payload: professionalPayload(clinic)})).rejects.toThrow(
                PreconditionException
            );
            expect(memberRepository.save).not.toHaveBeenCalled();

            await service.execute({actor, payload: professionalPayload(clinic, true)});

            expect(license.extraProfessionals).toBe(1);
            expect(licenseRepository.save).toHaveBeenCalledWith(license);
            expect(dispatcher.dispatch).toHaveBeenCalledWith(expect.objectContaining({clinicId: clinic.id}), license);
            expect(memberRepository.save).toHaveBeenCalledTimes(1);
        });
    });

    describe('on a solo account', () => {
        it('lets the creator become its single member', async () => {
            const {actor, clinic, memberRepository, service} = setup(ClinicAccountType.SOLO);
            const payload = {
                clinicId: clinic.id.toString(),
                userId: actor.userId.toString(),
                roles: [ClinicMemberRole.OWNER, ClinicMemberRole.PROFESSIONAL],
            };

            await expect(service.execute({actor, payload})).resolves.toMatchObject({clinicId: clinic.id.toString()});
            expect(memberRepository.save).toHaveBeenCalledTimes(1);
        });

        it('refuses a second member', async () => {
            const {actor, clinic, memberRepository, service} = setup(ClinicAccountType.SOLO);
            const {members} = managerOf(clinic, actor);

            memberRepository.findByClinicId.mockResolvedValue(members);
            memberRepository.findById.mockResolvedValue(members[0] ?? null);

            await expect(service.execute({actor, payload: professionalPayload(clinic)})).rejects.toThrow(
                AccessDeniedException
            );
            expect(memberRepository.save).not.toHaveBeenCalled();
        });
    });
});
