import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import {DocumentPermissionDto, GrantDocumentPermissionDto} from '@application/document-permission/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {ClinicMemberId} from '@domain/clinic-member/entities';
import {ClinicId} from '@domain/clinic/entities';
import {DocumentPermissionRepository} from '@domain/document-permission/document-permission.repository';
import {DocumentEntityType, DocumentPermission} from '@domain/document-permission/entities';
import {EventDispatcher} from '@domain/event';
import {RecordId} from '@domain/record/entities';
import {RecordRepository} from '@domain/record/record.repository';

export {DocumentPermissionCleanupService} from '@application/document-permission/services/document-permission-cleanup.service';

@Injectable()
export class GrantDocumentPermissionService implements ApplicationService<
    GrantDocumentPermissionDto,
    DocumentPermissionDto
> {
    constructor(
        private readonly permissionRepository: DocumentPermissionRepository,
        private readonly memberRepository: ClinicMemberRepository,
        private readonly recordRepository: RecordRepository,
        private readonly recordAuthorAccess: RecordAuthorAccess,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor, payload}: Command<GrantDocumentPermissionDto>): Promise<DocumentPermissionDto> {
        const clinicId = ClinicId.from(payload.clinicId);
        const memberId = ClinicMemberId.from(payload.memberId);

        assertEntityBelongsToClinic(clinicId, actor.clinicId);
        const [member, targetClinicId] = await Promise.all([
            this.memberRepository.findById(memberId),
            this.permissionRepository.findTargetClinic(payload.entityType, payload.entityId),
        ]);

        if (member === null || !member.isActive || targetClinicId === null) {
            throw new ResourceNotFoundException('Member or document not found.');
        }

        assertEntityBelongsToClinic(member.clinicId, actor.clinicId);
        assertEntityBelongsToClinic(targetClinicId, actor.clinicId);

        // Registro sigiloso (F22): só o autor libera a leitura; o gestor pode apenas retirar acesso.
        const confidentialRecord =
            payload.entityType === DocumentEntityType.RECORD
                ? await this.recordRepository.findById(RecordId.from(payload.entityId))
                : null;
        const isConfidential = confidentialRecord?.isAuthorOnly() ?? false;

        if (confidentialRecord !== null && isConfidential && payload.canView) {
            this.recordAuthorAccess.assertCanShare(actor, confidentialRecord);
        }

        const permission = DocumentPermission.create({
            clinicId,
            memberId,
            entityType: payload.entityType,
            entityId: payload.entityId,
            canView: payload.canView,
            grantedByMemberId: actor.clinicMemberId,
            reason: payload.reason ?? null,
        });

        await this.permissionRepository.save(permission);
        this.eventDispatcher.dispatch(actor, permission);

        if (isConfidential) {
            await this.recordAuthorAccess.audit(
                actor,
                payload.entityId,
                payload.canView ? 'CONFIDENTIAL_RECORD:GRANT' : 'CONFIDENTIAL_RECORD:REVOKE'
            );
        }

        return new DocumentPermissionDto(permission);
    }
}
