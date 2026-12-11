import {AiSpecialtyGroup} from '@domain/form-template/entities/ai-specialty-group';

/**
 * Profissão regulamentada do profissional. Define o perfil (rótulos do prontuário, conselho,
 * documentos, condutas e formulários sugeridos) aplicado sobre o mesmo prontuário, agenda e
 * financeiro. Ver `docs/plans/F15-perfil-por-profissao.md`.
 */
export enum ProfessionKind {
    MEDICINE = 'MEDICINE',
    PHYSIOTHERAPY = 'PHYSIOTHERAPY',
    PSYCHOLOGY = 'PSYCHOLOGY',
    NUTRITION = 'NUTRITION',
    NURSING = 'NURSING',
    OTHER = 'OTHER',
}

/** Conselho profissional onde o registro do profissional é emitido. */
export enum CouncilKind {
    CRM = 'CRM',
    CREFITO = 'CREFITO',
    CRP = 'CRP',
    CRN = 'CRN',
    COREN = 'COREN',
}

const PROFESSION_BY_SPECIALTY_GROUP: Record<AiSpecialtyGroup, ProfessionKind> = {
    [AiSpecialtyGroup.MEDICINA_GERAL]: ProfessionKind.MEDICINE,
    [AiSpecialtyGroup.MEDICINA_ESPECIALIZADA]: ProfessionKind.MEDICINE,
    [AiSpecialtyGroup.REABILITACAO]: ProfessionKind.PHYSIOTHERAPY,
    [AiSpecialtyGroup.SAUDE_MENTAL]: ProfessionKind.PSYCHOLOGY,
    [AiSpecialtyGroup.NUTRICAO_DIETETICA]: ProfessionKind.NUTRITION,
    [AiSpecialtyGroup.ENFERMAGEM]: ProfessionKind.NURSING,
    [AiSpecialtyGroup.OUTROS]: ProfessionKind.OTHER,
};

/**
 * Profissão inferida a partir do grupo de especialidade de IA. Usada como valor inicial no
 * cadastro e na migração; o cadastro do profissional pode ajustar manualmente.
 *
 * Sem grupo conhecido, assume MEDICINE para manter o comportamento atual do sistema.
 */
export function professionKindFromSpecialtyGroup(group: AiSpecialtyGroup | null): ProfessionKind {
    if (group === null) {
        return ProfessionKind.MEDICINE;
    }

    return PROFESSION_BY_SPECIALTY_GROUP[group];
}

/**
 * Profissão a partir do texto livre da especialidade e do grupo de IA. Corrige os casos em que o
 * grupo de IA junta profissões diferentes (psiquiatria é medicina, mas cai em SAUDE_MENTAL).
 */
export function inferProfessionKind(specialty: string | null, group: AiSpecialtyGroup | null): ProfessionKind {
    if (specialty !== null && /psiquiatr/i.test(specialty)) {
        return ProfessionKind.MEDICINE;
    }

    return professionKindFromSpecialtyGroup(group);
}
