import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {PaginatedDto} from '@application/@shared/dto';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import {RecordDto, SearchRecordsDto} from '@application/record/dtos';
import {AccessDeniedException, AccessDeniedReason, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {PatientRepository} from '@domain/patient/patient.repository';
import {confidentialRecordPlaceholder, type ProfessionKind} from '@domain/professional-profile/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import type {Record} from '@domain/record/entities';
import {RecordRepository} from '@domain/record/record.repository';

@Injectable()
export class SearchRecordsService implements ApplicationService<SearchRecordsDto, PaginatedDto<RecordDto>> {
    constructor(
        private readonly recordRepository: RecordRepository,
        private readonly patientRepository: PatientRepository,
        private readonly professionalRepository: ProfessionalRepository,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly recordAuthorAccess: RecordAuthorAccess
    ) {}

    async execute({actor, payload}: Command<SearchRecordsDto>): Promise<PaginatedDto<RecordDto>> {
        const {term, sort, patientId, attendanceType, clinicalStatus, dateStart, dateEnd, source, ...rest} = payload;
        const authorScope = await this.recordAuthorAccess.authorScope(actor);
        const grantedRecordIds =
            authorScope.kind === 'all' ? [] : await this.recordAuthorAccess.grantedRecordIds(actor);

        if (authorScope.kind === 'none' && grantedRecordIds.length === 0) return {data: [], totalCount: 0};

        if (patientId) {
            const patient = await this.patientRepository.findById(patientId);

            if (patient === null) throw new ResourceNotFoundException('Patient not found.', patientId.toString());
            assertEntityBelongsToClinic(patient.clinicId, actor.clinicId);
        }

        const visibility = authorScope.kind === 'all' ? null : await this.patientAccessChecker.recordVisibility(actor);

        if (
            patientId &&
            visibility !== null &&
            !visibility.patientIds.some((id) => id.equals(patientId)) &&
            visibility.allowedRecordIds.length === 0
        ) {
            throw new AccessDeniedException('Patient access denied.', AccessDeniedReason.NOT_ALLOWED);
        }

        if (visibility !== null && visibility.patientIds.length === 0 && visibility.allowedRecordIds.length === 0) {
            return {data: [], totalCount: 0};
        }

        const result = await this.recordRepository.search(
            {
                ...rest,
                sort: sort ?? undefined,
            },
            {
                term: term ?? undefined,
                patientId: patientId ?? undefined,
                accessPatientIds: visibility?.patientIds,
                allowedRecordIds: visibility?.allowedRecordIds,
                deniedRecordIds: visibility?.deniedRecordIds,
                clinicId: actor.clinicId ?? undefined,
                readableBy:
                    authorScope.kind === 'all'
                        ? undefined
                        : {
                              memberId: authorScope.kind === 'author' ? authorScope.memberId : null,
                              recordIds: grantedRecordIds,
                          },
                attendanceType: attendanceType ?? undefined,
                clinicalStatus: clinicalStatus ?? undefined,
                dateStart: dateStart ?? undefined,
                dateEnd: dateEnd ?? undefined,
                source: source ?? undefined,
            }
        );

        // Só o SUPER_ADMIN alcança registros sigilosos de outros autores aqui: vê que houve
        // atendimento, nunca o conteúdo (F22).
        const kinds =
            authorScope.kind === 'all' ? await this.professionKinds(result.data) : new Map<string, ProfessionKind>();

        return {
            data: result.data.map((record) =>
                authorScope.kind === 'all' && record.isAuthorOnly()
                    ? new RecordDto(
                          record,
                          confidentialRecordPlaceholder(
                              kinds.get(record.responsibleProfessionalId.toString()) ?? null,
                              record.eventDate ?? record.createdAt
                          )
                      )
                    : new RecordDto(record)
            ),
            totalCount: result.totalCount,
        };
    }

    private async professionKinds(records: Record[]): Promise<Map<string, ProfessionKind>> {
        const professionalIds = new Map(
            records
                .filter((record) => record.isAuthorOnly())
                .map((record) => [record.responsibleProfessionalId.toString(), record.responsibleProfessionalId])
        );
        const kinds = new Map<string, ProfessionKind>();

        for (const [key, id] of professionalIds) {
            const professional = await this.professionalRepository.findById(id);

            if (professional !== null) kinds.set(key, professional.professionKind);
        }

        return kinds;
    }
}
