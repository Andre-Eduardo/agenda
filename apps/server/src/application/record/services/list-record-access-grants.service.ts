import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import {DocumentPermissionDto} from '@application/document-permission/dtos';
import {GetRecordDto} from '@application/record/dtos';
import {ResourceNotFoundException} from '@domain/@shared/exceptions';
import {DocumentPermissionRepository} from '@domain/document-permission/document-permission.repository';
import {DocumentEntityType} from '@domain/document-permission/entities';
import {RecordRepository} from '@domain/record/record.repository';

/** Quem o autor liberou para ler o registro. Só o autor consulta. */
@Injectable()
export class ListRecordAccessGrantsService implements ApplicationService<GetRecordDto, DocumentPermissionDto[]> {
    constructor(
        private readonly recordRepository: RecordRepository,
        private readonly permissionRepository: DocumentPermissionRepository,
        private readonly recordAuthorAccess: RecordAuthorAccess
    ) {}

    async execute({actor, payload}: Command<GetRecordDto>): Promise<DocumentPermissionDto[]> {
        const record = await this.recordRepository.findById(payload.id);

        if (record === null) throw new ResourceNotFoundException('Record not found.', payload.id.toString());

        this.recordAuthorAccess.assertCanShare(actor, record);

        const permissions = await this.permissionRepository.findByEntity(
            DocumentEntityType.RECORD,
            record.id.toString()
        );

        return permissions
            .filter((permission) => permission.clinicId.equals(actor.clinicId))
            .map((permission) => new DocumentPermissionDto(permission));
    }
}
