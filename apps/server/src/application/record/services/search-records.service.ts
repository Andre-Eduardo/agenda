import {Injectable} from '@nestjs/common';
import {ApplicationService, Command} from '@application/@shared/application.service';
import {PaginatedDto} from '@application/@shared/dto';
import {assertEntityBelongsToClinic} from '@application/@shared/validators/cross-tenant.validator';
import {PatientAccessChecker} from '@application/clinic-patient-access/services/patient-access-checker.service';
import {RecordAuthorAccess} from '@application/clinic-patient-access/services/record-author-access.service';
import {RecordDto, SearchRecordsDto} from '@application/record/dtos';
import {RecordPeopleResolver} from '@application/record/services/record-people.service';
import {AccessDeniedException, AccessDeniedReason, ResourceNotFoundException} from '@domain/@shared/exceptions';
import {PatientRepository} from '@domain/patient/patient.repository';
import {authorRestrictedRecordPlaceholder, confidentialRecordPlaceholder} from '@domain/professional-profile/entities';
import type {Record} from '@domain/record/entities';
import {RecordRepository} from '@domain/record/record.repository';

@Injectable()
export class SearchRecordsService implements ApplicationService<SearchRecordsDto, PaginatedDto<RecordDto>> {
    constructor(
        private readonly recordRepository: RecordRepository,
        private readonly patientRepository: PatientRepository,
        private readonly patientAccessChecker: PatientAccessChecker,
        private readonly recordAuthorAccess: RecordAuthorAccess,
        private readonly recordPeople: RecordPeopleResolver
    ) {}

    async execute({actor, payload}: Command<SearchRecordsDto>): Promise<PaginatedDto<RecordDto>> {
        const {term, sort, patientId, attendanceType, clinicalStatus, dateStart, dateEnd, source, ...rest} = payload;
        const authorScope = await this.recordAuthorAccess.authorScope(actor);
        const grantedRecordIds =
            authorScope.kind === 'all' ? [] : await this.recordAuthorAccess.grantedRecordIds(actor);
        // Quem tem acesso ao prontuário vê que cada evolução existe (data, autor, tipo); só o autor lê o
        // conteúdo. A busca por termo e o filtro de situação clínica olham o conteúdo, então nesses
        // casos a lista fica restrita ao que o ator pode ler, para não vazar o texto pelo filtro.
        const listsExistence = !term && !clinicalStatus;

        if (!listsExistence && authorScope.kind === 'none' && grantedRecordIds.length === 0) {
            return {data: [], totalCount: 0};
        }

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
                    listsExistence || authorScope.kind === 'all'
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

        const granted = new Set(grantedRecordIds.map((id) => id.toString()));

        const canRead = (record: Record): boolean => {
            if (authorScope.kind === 'all') return !record.isAuthorOnly();

            if (authorScope.kind === 'author' && record.isAuthoredBy(authorScope.memberId)) return true;

            return record.isAuthorOnly() && granted.has(record.id.toString());
        };

        const peopleOf = await this.recordPeople.resolve(actor.clinicId, result.data);

        return {
            data: result.data.map((record) => {
                const people = peopleOf(record);

                if (canRead(record)) return new RecordDto(record, {people});

                const date = record.eventDate ?? record.createdAt;

                return new RecordDto(record, {
                    people,
                    redactedTitle: record.isAuthorOnly()
                        ? confidentialRecordPlaceholder(people.responsibleProfessionKind, date)
                        : authorRestrictedRecordPlaceholder(date),
                });
            }),
            totalCount: result.totalCount,
        };
    }
}
