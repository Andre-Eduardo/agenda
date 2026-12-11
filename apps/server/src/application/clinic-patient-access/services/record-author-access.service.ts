import {Inject, Injectable} from '@nestjs/common';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import type {Actor} from '@domain/@shared/actor';
import {AccessDeniedException, AccessDeniedReason} from '@domain/@shared/exceptions';
import {AuditLogRepository} from '@domain/audit/audit-log.repository';
import {GlobalRole} from '@domain/auth/global-role';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberRole, type ClinicMemberId} from '@domain/clinic-member/entities';
import {DocumentPermissionRepository} from '@domain/document-permission/document-permission.repository';
import {type DocumentPermission, DocumentEntityType} from '@domain/document-permission/entities';
import {PatientId} from '@domain/patient/entities';
import {type Record, RecordId} from '@domain/record/entities';
import {UserRepository} from '@domain/user/user.repository';

type RecordAuthorScope = {kind: 'all'} | {kind: 'none'} | {kind: 'author'; memberId: ClinicMemberId};

/** Recurso gravado no audit log para leituras de registro sigiloso e concessões sobre ele. */
export const CONFIDENTIAL_RECORD_AUDIT_RESOURCE = 'ConfidentialRecord';

export type ConfidentialRecordAuditAction =
    | 'CONFIDENTIAL_RECORD:READ'
    | 'CONFIDENTIAL_RECORD:READ_BY_GRANT'
    | 'CONFIDENTIAL_RECORD:GRANT'
    | 'CONFIDENTIAL_RECORD:REVOKE';

/**
 * Escopo de leitura e escrita dos registros clínicos (evoluções).
 *
 * - O autor (`createdByMemberId`, com papel PROFESSIONAL) lê e edita o que escreveu.
 * - O SUPER_ADMIN lê os registros `STANDARD` da clínica ativa.
 * - Registro `AUTHOR_ONLY` (F22): ninguém além do autor, nem OWNER, ADMIN, SUPER_ADMIN ou suporte.
 * - Concessão de leitura (`DocumentPermission.canView`) feita pelo próprio autor libera só a leitura
 *   de um registro `AUTHOR_ONLY` a outro membro (supervisão, substituição). Para os registros
 *   `STANDARD` segue valendo a decisão da matriz RBAC: concessão não amplia o escopo de autoria.
 */
@Injectable()
export class RecordAuthorAccess {
    constructor(
        private readonly userRepository: UserRepository,
        private readonly memberRepository: ClinicMemberRepository,
        private readonly patientAccess: PatientAccessChecker,
        private readonly documentPermissionRepository: DocumentPermissionRepository,
        // AuditLogRepository is an interface + Symbol token: inject explicitly.
        @Inject(AuditLogRepository) private readonly auditLogRepository: AuditLogRepository
    ) {}

    async authorScope(actor: Actor): Promise<RecordAuthorScope> {
        const user = await this.userRepository.findById(actor.userId);

        if (user?.globalRole === GlobalRole.SUPER_ADMIN) return {kind: 'all'};

        const member = await this.memberRepository.findById(actor.clinicMemberId);

        if (
            !user ||
            !member?.isActive ||
            !member.clinicId.equals(actor.clinicId) ||
            !member.userId.equals(actor.userId) ||
            !member.roles.includes(ClinicMemberRole.PROFESSIONAL)
        ) {
            return {kind: 'none'};
        }

        return {kind: 'author', memberId: member.id};
    }

    /**
     * IDs dos registros que outros autores liberaram para leitura do ator. A busca só os aplica a
     * registros `AUTHOR_ONLY`; a checagem fina (concessão feita pelo autor) fica em {@link assertCanRead}.
     */
    async grantedRecordIds(actor: Actor): Promise<RecordId[]> {
        const member = await this.memberRepository.findById(actor.clinicMemberId);

        if (!member?.isActive || member.supportAccess || !member.clinicId.equals(actor.clinicId)) return [];

        const grants = await this.documentPermissionRepository.findByMemberAndType(
            actor.clinicId,
            actor.clinicMemberId,
            DocumentEntityType.RECORD
        );

        return grants
            .filter((grant) => this.isValidGrant(grant, actor) && grant.grantedByMemberId !== null)
            .map((grant) => RecordId.from(grant.entityId));
    }

    async assertCanRead(actor: Actor, record: Record): Promise<void> {
        assertEntityBelongsToClinic(record.clinicId, actor.clinicId);
        const author = await this.authorScope(actor);

        if (author.kind === 'author' && record.isAuthoredBy(author.memberId)) {
            await this.assertAuthorDocumentAccess(actor, record);

            if (record.isAuthorOnly()) await this.audit(actor, record.id.toString(), 'CONFIDENTIAL_RECORD:READ');

            return;
        }

        if (author.kind === 'all' && !record.isAuthorOnly()) return;

        if (record.isAuthorOnly() && (await this.hasAuthorGrant(actor, record))) {
            await this.audit(actor, record.id.toString(), 'CONFIDENTIAL_RECORD:READ_BY_GRANT');

            return;
        }

        this.deny();
    }

    /** Editar, assinar, reabrir e apagar: só o autor; o SUPER_ADMIN só nos registros `STANDARD`. */
    async assertCanWrite(actor: Actor, record: Record): Promise<void> {
        assertEntityBelongsToClinic(record.clinicId, actor.clinicId);
        const author = await this.authorScope(actor);

        if (author.kind === 'all' && !record.isAuthorOnly()) return;

        if (author.kind !== 'author' || !record.isAuthoredBy(author.memberId)) this.deny();

        await this.assertAuthorDocumentAccess(actor, record);
    }

    /** Só o autor concede ou revoga a leitura de um registro `AUTHOR_ONLY`. */
    assertCanShare(actor: Actor, record: Record): void {
        assertEntityBelongsToClinic(record.clinicId, actor.clinicId);

        if (!record.isAuthoredBy(actor.clinicMemberId)) this.deny();
    }

    audit(actor: Actor, recordId: string, action: ConfidentialRecordAuditAction): Promise<void> {
        return this.auditLogRepository.append({
            clinicId: actor.clinicId.toString(),
            actorUserId: actor.userId.toString(),
            actorMemberId: actor.clinicMemberId.toString(),
            resource: CONFIDENTIAL_RECORD_AUDIT_RESOURCE,
            resourceId: recordId,
            action,
            result: 'SUCCESS',
            statusCode: 200,
            ip: actor.ip,
        });
    }

    private async assertAuthorDocumentAccess(actor: Actor, record: Record): Promise<void> {
        await this.patientAccess.assertCanReadDocument(
            actor,
            PatientId.from(record.patientId.toString()),
            DocumentEntityType.RECORD,
            record.id.toString()
        );
    }

    private async hasAuthorGrant(actor: Actor, record: Record): Promise<boolean> {
        const member = await this.memberRepository.findById(actor.clinicMemberId);

        if (!member?.isActive || member.supportAccess || !member.clinicId.equals(actor.clinicId)) return false;

        const grant = await this.documentPermissionRepository.findByMemberAndEntity(
            actor.clinicMemberId,
            DocumentEntityType.RECORD,
            record.id.toString()
        );

        return (
            grant !== null &&
            this.isValidGrant(grant, actor) &&
            grant.entityId === record.id.toString() &&
            grant.grantedByMemberId !== null &&
            record.isAuthoredBy(grant.grantedByMemberId)
        );
    }

    private isValidGrant(grant: DocumentPermission, actor: Actor): boolean {
        return (
            grant.canView &&
            grant.entityType === DocumentEntityType.RECORD &&
            grant.clinicId.equals(actor.clinicId) &&
            grant.memberId.equals(actor.clinicMemberId)
        );
    }

    private deny(): never {
        throw new AccessDeniedException('Record access denied.', AccessDeniedReason.NOT_ALLOWED);
    }
}
