import {mock} from 'jest-mock-extended';
import type {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import type {Actor} from '@domain/@shared/actor';
import {AccessDeniedException} from '@domain/@shared/exceptions';
import type {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {GlobalRole} from '@domain/auth/global-role';
import type {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMember, ClinicMemberId, ClinicMemberRole} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import type {DocumentPermissionRepository} from '@domain/document-permission/document-permission.repository';
import {DocumentEntityType, DocumentPermission} from '@domain/document-permission/entities';
import {PatientId} from '@domain/patient/entities';
import {ProfessionalId} from '@domain/professional/entities';
import {Record, RecordConfidentiality, RecordSource} from '@domain/record/entities';
import {fakeUser} from '@domain/user/entities/__tests__/fake-user';
import type {UserRepository} from '@domain/user/user.repository';

type Reader = 'author' | 'other-professional' | 'owner' | 'super-admin' | 'support';

const clinicId = ClinicId.generate();
const authorMemberId = ClinicMemberId.generate();

function buildRecord(confidentiality: RecordConfidentiality): Record {
    return Record.create({
        clinicId,
        createdByMemberId: authorMemberId,
        responsibleProfessionalId: ProfessionalId.generate(),
        patientId: PatientId.generate(),
        subjective: 'Conteúdo da sessão',
        conductTags: [],
        confidentiality,
        source: RecordSource.MANUAL,
        files: [],
        wasHumanEdited: false,
        isLocked: false,
    });
}

function buildMember(actor: Actor, reader: Reader): ClinicMember {
    const roles: {[key in Reader]: ClinicMemberRole[]} = {
        author: [ClinicMemberRole.PROFESSIONAL],
        'other-professional': [ClinicMemberRole.PROFESSIONAL],
        owner: [ClinicMemberRole.OWNER, ClinicMemberRole.PROFESSIONAL],
        'super-admin': [ClinicMemberRole.VIEWER],
        support: [ClinicMemberRole.VIEWER],
    };
    const member = ClinicMember.create({
        userId: actor.userId,
        clinicId,
        roles: roles[reader],
        displayName: null,
        color: null,
        isActive: true,
        invitedByMemberId: null,
    });

    member.id = actor.clinicMemberId;
    member.supportAccess = reader === 'support' || reader === 'super-admin';

    return member;
}

function globalRoleOf(reader: Reader): GlobalRole {
    if (reader === 'super-admin') return GlobalRole.SUPER_ADMIN;

    return reader === 'support' ? GlobalRole.SUPPORT : GlobalRole.NONE;
}

function setup(reader: Reader) {
    const userRepository = mock<UserRepository>();
    const memberRepository = mock<ClinicMemberRepository>();
    const patientAccess = mock<PatientAccessChecker>();
    const documentPermissionRepository = mock<DocumentPermissionRepository>();
    const auditLogRepository = mock<AuditLogRepository>();
    const user = fakeUser({globalRole: globalRoleOf(reader)});
    const actor: Actor = {
        userId: user.id,
        clinicId,
        clinicMemberId: reader === 'author' ? authorMemberId : ClinicMemberId.generate(),
        ip: '127.0.0.1',
    };

    userRepository.findById.mockResolvedValue(user);
    memberRepository.findById.mockResolvedValue(buildMember(actor, reader));
    documentPermissionRepository.findByMemberAndEntity.mockResolvedValue(null);

    const access = new RecordAuthorAccess(
        userRepository,
        memberRepository,
        patientAccess,
        documentPermissionRepository,
        auditLogRepository
    );

    return {access, actor, documentPermissionRepository, auditLogRepository};
}

function grant(actor: Actor, record: Record, grantedByMemberId: ClinicMemberId, canView = true): DocumentPermission {
    return DocumentPermission.create({
        clinicId,
        memberId: actor.clinicMemberId,
        entityType: DocumentEntityType.RECORD,
        entityId: record.id.toString(),
        canView,
        grantedByMemberId,
        reason: 'Supervisão',
    });
}

describe('RecordAuthorAccess', () => {
    describe('AUTHOR_ONLY record', () => {
        const record = buildRecord(RecordConfidentiality.AUTHOR_ONLY);

        it('lets the author read and audits the read', async () => {
            const {access, actor, auditLogRepository} = setup('author');

            await expect(access.assertCanRead(actor, record)).resolves.toBeUndefined();
            expect(auditLogRepository.append).toHaveBeenCalledWith(
                expect.objectContaining({resource: 'ConfidentialRecord', action: 'CONFIDENTIAL_RECORD:READ'})
            );
        });

        it.each<Reader>(['other-professional', 'owner', 'super-admin', 'support'])(
            'denies the read to %s',
            async (reader) => {
                const {access, actor} = setup(reader);

                await expect(access.assertCanRead(actor, record)).rejects.toThrow(AccessDeniedException);
            }
        );

        it('lets a member read when the author granted access, and audits it', async () => {
            const {access, actor, documentPermissionRepository, auditLogRepository} = setup('other-professional');

            documentPermissionRepository.findByMemberAndEntity.mockResolvedValue(grant(actor, record, authorMemberId));

            await expect(access.assertCanRead(actor, record)).resolves.toBeUndefined();
            expect(auditLogRepository.append).toHaveBeenCalledWith(
                expect.objectContaining({action: 'CONFIDENTIAL_RECORD:READ_BY_GRANT', resourceId: record.id.toString()})
            );
        });

        it('ignores a grant made by someone other than the author', async () => {
            const {access, actor, documentPermissionRepository} = setup('other-professional');

            documentPermissionRepository.findByMemberAndEntity.mockResolvedValue(
                grant(actor, record, ClinicMemberId.generate())
            );

            await expect(access.assertCanRead(actor, record)).rejects.toThrow(AccessDeniedException);
        });

        it('ignores a revoked grant', async () => {
            const {access, actor, documentPermissionRepository} = setup('other-professional');

            documentPermissionRepository.findByMemberAndEntity.mockResolvedValue(
                grant(actor, record, authorMemberId, false)
            );

            await expect(access.assertCanRead(actor, record)).rejects.toThrow(AccessDeniedException);
        });

        it('keeps writes with the author only, even for a grantee or the super admin', async () => {
            const grantee = setup('other-professional');

            grantee.documentPermissionRepository.findByMemberAndEntity.mockResolvedValue(
                grant(grantee.actor, record, authorMemberId)
            );

            await expect(grantee.access.assertCanWrite(grantee.actor, record)).rejects.toThrow(AccessDeniedException);

            const superAdmin = setup('super-admin');

            await expect(superAdmin.access.assertCanWrite(superAdmin.actor, record)).rejects.toThrow(
                AccessDeniedException
            );

            const author = setup('author');

            await expect(author.access.assertCanWrite(author.actor, record)).resolves.toBeUndefined();
        });

        it('only lets the author share', () => {
            const owner = setup('owner');

            expect(() => owner.access.assertCanShare(owner.actor, record)).toThrow(AccessDeniedException);

            const author = setup('author');

            expect(() => author.access.assertCanShare(author.actor, record)).not.toThrow();
        });
    });

    describe('STANDARD record', () => {
        const record = buildRecord(RecordConfidentiality.STANDARD);

        it('keeps the super admin read without auditing it as confidential', async () => {
            const {access, actor, auditLogRepository} = setup('super-admin');

            await expect(access.assertCanRead(actor, record)).resolves.toBeUndefined();
            expect(auditLogRepository.append).not.toHaveBeenCalled();
        });

        it('denies another professional without a grant', async () => {
            const {access, actor} = setup('other-professional');

            await expect(access.assertCanRead(actor, record)).rejects.toThrow(AccessDeniedException);
        });

        it('lists only author-made grants for search', async () => {
            const {access, actor, documentPermissionRepository} = setup('other-professional');
            const byAuthor = grant(actor, record, authorMemberId);
            const revoked = grant(actor, buildRecord(RecordConfidentiality.STANDARD), authorMemberId, false);

            documentPermissionRepository.findByMemberAndType.mockResolvedValue([byAuthor, revoked]);

            await expect(access.grantedRecordIds(actor)).resolves.toEqual([record.id]);
        });
    });
});
