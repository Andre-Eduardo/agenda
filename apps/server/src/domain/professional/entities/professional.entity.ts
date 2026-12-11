import {
    AggregateRoot,
    type AllEntityProps,
    type CreateEntity,
    type EntityJson,
    type EntityProps,
} from '@domain/@shared/entity';
import {EntityId} from '@domain/@shared/entity/id';
import type {ClinicMemberId} from '@domain/clinic-member/entities';
import type {AiSpecialtyGroup} from '@domain/form-template/entities';
import {
    type CouncilKind,
    type ProfessionKind,
    inferProfessionKind,
} from '@domain/professional-profile/entities/profession-kind';
import {
    ProfessionalCreatedEvent,
    ProfessionalChangedEvent,
    ProfessionalDeletedEvent,
} from '@domain/professional/events';
import type {RoomId} from '@domain/room/entities';

export type ProfessionalProps = EntityProps<Professional>;
export type CreateProfessional = Omit<CreateEntity<Professional>, 'professionKind' | 'council' | 'councilState'> &
    Partial<Pick<ProfessionalProps, 'professionKind' | 'council' | 'councilState'>>;
export type UpdateProfessional = Partial<ProfessionalProps>;

/**
 * Profissional de saúde — extensão 1:1 de ClinicMember (apenas role=PROFESSIONAL).
 *
 * MUDANÇAS:
 * - Não extende mais Person (dados pessoais ficam em User via ClinicMember)
 * - Não tem mais relação direta com User (vai via ClinicMember)
 * - Não tem mais ProfessionalConfig (color migrou para ClinicMember)
 * - Aparece nas relações de "responsabilidade clínica" (responsibleProfessionalId)
 * - specialtyNormalized migrou de Specialty → AiSpecialtyGroup (Bloco 1)
 */
export class Professional extends AggregateRoot<ProfessionalId> {
    clinicMemberId: ClinicMemberId;
    registrationNumber: string | null;
    /** Campo livre — "Neuropsicologia", "Ortopedia Pediátrica", etc. */
    specialty: string | null;
    /** Grupo de IA derivado do campo `specialty`. Usado para roteamento do agente. */
    specialtyNormalized: AiSpecialtyGroup | null;
    /** Sala usada por padrão ao agendar com este profissional (pode ser trocada por agendamento). */
    defaultRoomId: RoomId | null;
    /** Profissão que define o perfil (rótulos, documentos, condutas). Ver F15. */
    professionKind: ProfessionKind;
    /** Conselho onde o registro foi emitido (CRM, CREFITO, CRP...). */
    council: CouncilKind | null;
    /** UF do conselho regional (ex.: "SP"). */
    councilState: string | null;

    constructor(props: AllEntityProps<Professional>) {
        super(props);
        this.clinicMemberId = props.clinicMemberId;
        this.registrationNumber = props.registrationNumber ?? null;
        this.specialty = props.specialty ?? null;
        this.specialtyNormalized = props.specialtyNormalized ?? null;
        this.defaultRoomId = props.defaultRoomId ?? null;
        this.professionKind = props.professionKind;
        this.council = props.council ?? null;
        this.councilState = props.councilState ?? null;
    }

    static create(props: CreateProfessional): Professional {
        const now = new Date();

        const professional = new Professional({
            ...props,
            id: ProfessionalId.generate(),
            clinicMemberId: props.clinicMemberId,
            registrationNumber: props.registrationNumber ?? null,
            specialty: props.specialty ?? null,
            specialtyNormalized: props.specialtyNormalized ?? null,
            defaultRoomId: props.defaultRoomId ?? null,
            professionKind:
                props.professionKind ?? inferProfessionKind(props.specialty ?? null, props.specialtyNormalized ?? null),
            council: props.council ?? null,
            councilState: props.councilState ?? null,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
        });

        professional.addEvent(new ProfessionalCreatedEvent({professional, timestamp: now}));

        return professional;
    }

    delete(): void {
        super.delete();
        this.addEvent(new ProfessionalDeletedEvent({professional: this}));
    }

    change(props: UpdateProfessional): void {
        const oldState = new Professional(this);

        if (props.registrationNumber !== undefined) {
            this.registrationNumber = props.registrationNumber;
        }

        if (props.specialty !== undefined) {
            this.specialty = props.specialty;
        }

        if (props.specialtyNormalized !== undefined) {
            this.specialtyNormalized = props.specialtyNormalized;
        }

        if (props.defaultRoomId !== undefined) {
            this.defaultRoomId = props.defaultRoomId;
        }

        if (props.professionKind !== undefined) {
            this.professionKind = props.professionKind;
        }

        if (props.council !== undefined) {
            this.council = props.council;
        }

        if (props.councilState !== undefined) {
            this.councilState = props.councilState;
        }

        this.addEvent(new ProfessionalChangedEvent({oldState, newState: this}));
    }

    toJSON(): EntityJson<Professional> {
        return {
            id: this.id.toJSON(),
            clinicMemberId: this.clinicMemberId.toJSON(),
            registrationNumber: this.registrationNumber,
            specialty: this.specialty,
            specialtyNormalized: this.specialtyNormalized,
            defaultRoomId: this.defaultRoomId?.toJSON() ?? null,
            professionKind: this.professionKind,
            council: this.council,
            councilState: this.councilState,
            createdAt: this.createdAt.toJSON(),
            updatedAt: this.updatedAt.toJSON(),
            deletedAt: this.deletedAt?.toJSON() ?? null,
        };
    }
}

export class ProfessionalId extends EntityId<'ProfessionalId'> {
    static from(value: string): ProfessionalId {
        return new ProfessionalId(value);
    }

    static generate(): ProfessionalId {
        return new ProfessionalId();
    }
}
