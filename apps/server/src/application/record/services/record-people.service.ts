import {Injectable} from '@nestjs/common';
import type {RecordPeople} from '@application/record/dtos';
import {ClinicMemberRepository} from '@domain/clinic-member/clinic-member.repository';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {ClinicId} from '@domain/clinic/entities';
import type {ProfessionKind} from '@domain/professional-profile/entities';
import {ProfessionalRepository} from '@domain/professional/professional.repository';
import type {Record} from '@domain/record/entities';

const NO_PEOPLE: RecordPeople = {authorName: null, responsibleProfessionalName: null, responsibleProfessionKind: null};

/**
 * Resolve nomes de autor e profissional responsável de um lote de registros com poucas consultas
 * (um `findById` por profissional distinto e uma busca de nomes por lote).
 */
@Injectable()
export class RecordPeopleResolver {
    constructor(
        private readonly memberRepository: ClinicMemberRepository,
        private readonly professionalRepository: ProfessionalRepository
    ) {}

    async resolve(clinicId: ClinicId, records: Record[]): Promise<(record: Record) => RecordPeople> {
        if (records.length === 0) return () => NO_PEOPLE;

        const professionals = new Map<string, {memberId: ClinicMemberId; kind: ProfessionKind} | null>();

        for (const record of records) {
            const key = record.responsibleProfessionalId.toString();

            if (professionals.has(key)) continue;

            const professional = await this.professionalRepository.findById(record.responsibleProfessionalId);

            professionals.set(
                key,
                professional === null
                    ? null
                    : {memberId: professional.clinicMemberId, kind: professional.professionKind}
            );
        }

        const memberIds = new Map<string, ClinicMemberId>();

        for (const record of records) memberIds.set(record.createdByMemberId.toString(), record.createdByMemberId);

        for (const professional of professionals.values()) {
            if (professional !== null) memberIds.set(professional.memberId.toString(), professional.memberId);
        }

        const names = await this.memberRepository.findDisplayNamesByIds(clinicId, [...memberIds.values()]);

        return (record) => {
            const professional = professionals.get(record.responsibleProfessionalId.toString()) ?? null;

            return {
                authorName: names.get(record.createdByMemberId.toString()) ?? null,
                responsibleProfessionalName:
                    professional === null ? null : (names.get(professional.memberId.toString()) ?? null),
                responsibleProfessionKind: professional?.kind ?? null,
            };
        };
    }
}
