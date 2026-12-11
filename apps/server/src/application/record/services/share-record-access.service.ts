import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import {DocumentPermissionDto} from '@application/document-permission/dtos';
import {RecordAccessGrantDto} from '@application/record/dtos';
import {InvalidInputException, PreconditionException, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import {DocumentPermissionRepository} from '@domain/document-permission/document-permission.repository';
import {DocumentEntityType, DocumentPermission} from '@domain/document-permission/entities';
import {EventDispatcher} from '@domain/event';
import {RecordRepository} from '@domain/record/record.repository';

/**
 * O autor libera (ou retira) a leitura de um registro seu a outro membro da clínica:
 * supervisão, substituição, interconsulta (F22). Só para registro `AUTHOR_ONLY`, e só leitura.
 */
@Injectable()
export class ShareRecordAccessService implements ApplicationService<RecordAccessGrantDto, DocumentPermissionDto> {
    constructor(
        private readonly recordRepository: RecordRepository,
        private readonly memberRepository: ClinicMemberRepository,
        private readonly permissionRepository: DocumentPermissionRepository,
        private readonly recordAuthorAccess: RecordAuthorAccess,
        private readonly eventDispatcher: EventDispatcher
    ) {}

    async execute({actor, payload}: Command<RecordAccessGrantDto>): Promise<DocumentPermissionDto> {
        const record = await this.recordRepository.findById(payload.id);

        if (record === null) throw new ResourceNotFoundException('Record not found.', payload.id.toString());

        this.recordAuthorAccess.assertCanShare(actor, record);

        // Registro comum segue a matriz RBAC (concessão não amplia a autoria); só o sigiloso é liberável.
        if (!record.isAuthorOnly()) throw new PreconditionException('RECORD_NOT_CONFIDENTIAL');

        if (payload.memberId.equals(actor.clinicMemberId)) {
            throw new InvalidInputException('RECORD_SHARE_WITH_SELF');
        }

        const member = await this.memberRepository.findById(payload.memberId);

        if (member === null || !member.isActive || member.supportAccess) {
            throw new ResourceNotFoundException('Clinic member not found.', payload.memberId.toString());
        }

        assertEntityBelongsToClinic(member.clinicId, actor.clinicId);

        const existing = await this.permissionRepository.findByMemberAndEntity(
            member.id,
            DocumentEntityType.RECORD,
            record.id.toString()
        );
        const permission =
            existing ??
            DocumentPermission.create({
                clinicId: actor.clinicId,
                memberId: member.id,
                entityType: DocumentEntityType.RECORD,
                entityId: record.id.toString(),
                canView: payload.canView,
                grantedByMemberId: actor.clinicMemberId,
                reason: payload.reason ?? null,
            });

        if (existing !== null) {
            existing.change({
                canView: payload.canView,
                grantedByMemberId: actor.clinicMemberId,
                reason: payload.reason ?? null,
            });
        }

        await this.permissionRepository.save(permission);
        this.eventDispatcher.dispatch(actor, permission);
        await this.recordAuthorAccess.audit(
            actor,
            record.id.toString(),
            payload.canView ? 'CONFIDENTIAL_RECORD:GRANT' : 'CONFIDENTIAL_RECORD:REVOKE'
        );

        return new DocumentPermissionDto(permission);
    }
}
