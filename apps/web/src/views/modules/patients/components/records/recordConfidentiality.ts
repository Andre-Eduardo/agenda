import type {RecordKind} from '@agenda-app/client';

/** Rótulos dos tipos de registro do CFP (F22). A lista permitida vem do perfil da profissão. */
export const RECORD_KIND_LABELS: Record<RecordKind, string> = {
    ANAMNESIS: 'Anamnese',
    SESSION_EVOLUTION: 'Evolução da sessão',
    REFERRAL_OR_CLOSURE: 'Encaminhamento ou encerramento',
    ISSUED_DOCUMENT: 'Documento emitido',
    OTHER: 'Outro registro',
};

export function recordKindLabel(kind: RecordKind | null | undefined): string | null {
    return kind ? RECORD_KIND_LABELS[kind] : null;
}

export const CONFIDENTIAL_LABEL = 'Sigiloso';
export const CONFIDENTIAL_HINT = 'Só o autor lê este registro, nem a gestão da clínica nem a IA.';
