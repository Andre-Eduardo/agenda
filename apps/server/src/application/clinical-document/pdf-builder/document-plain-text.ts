import type {ClinicalDocument} from '@domain/clinical-document/entities';
import {ClinicalDocumentType} from '@domain/clinical-document/entities';

const TITLES: Record<ClinicalDocumentType, string> = {
    [ClinicalDocumentType.PRESCRIPTION]: 'Receituário',
    [ClinicalDocumentType.PRESCRIPTION_SPECIAL]: 'Receituário especial',
    [ClinicalDocumentType.MEDICAL_CERTIFICATE]: 'Atestado médico',
    [ClinicalDocumentType.REFERRAL]: 'Encaminhamento',
    [ClinicalDocumentType.EXAM_REQUEST]: 'Solicitação de exames',
    [ClinicalDocumentType.PSY_DECLARATION]: 'Declaração',
    [ClinicalDocumentType.PSY_CERTIFICATE]: 'Atestado psicológico',
    [ClinicalDocumentType.PSY_REPORT]: 'Relatório psicológico',
    [ClinicalDocumentType.PSY_EXPERT_REPORT]: 'Laudo psicológico',
    [ClinicalDocumentType.PSY_OPINION]: 'Parecer psicológico',
    [ClinicalDocumentType.PHYSIO_REPORT]: 'Relatório fisioterapêutico',
    [ClinicalDocumentType.PHYSIO_CERTIFICATE]: 'Declaração de comparecimento',
};

/** Rótulo de cada campo de conteúdo, na ordem em que aparece na cópia do prontuário. */
const FIELD_LABELS: ReadonlyArray<[string, string]> = [
    ['requester', 'Solicitante'],
    ['purpose', 'Finalidade'],
    ['attendance', 'Atendimento'],
    ['condition', 'Condição'],
    ['demand', 'Descrição da demanda'],
    ['procedure', 'Procedimento'],
    ['analysis', 'Análise'],
    ['conclusion', 'Conclusão'],
    ['references', 'Referências'],
    ['periodStart', 'Início do período'],
    ['periodEnd', 'Fim do período'],
    ['sessions', 'Sessões'],
    ['diagnosis', 'Diagnóstico cinético-funcional'],
    ['treatment', 'Tratamento realizado'],
    ['evolution', 'Evolução'],
    ['specialty', 'Especialidade'],
    ['reason', 'Motivo'],
    ['urgency', 'Prioridade'],
    ['daysOff', 'Dias de afastamento'],
    ['startDate', 'A partir de'],
    ['cid', 'CID'],
    ['observations', 'Observações'],
];

export function documentTitle(type: ClinicalDocumentType): string {
    return TITLES[type];
}

/** Texto simples do documento emitido, para a cópia no prontuário (sem listas de itens). */
export function documentPlainText(document: ClinicalDocument): {title: string; body: string} {
    const lines = FIELD_LABELS.flatMap(([key, label]) => {
        const value = document.contentJson[key];

        return typeof value === 'string' || typeof value === 'number' ? [`${label}: ${String(value)}`] : [];
    });

    return {title: `${TITLES[document.type]} emitido`, body: lines.join('\n')};
}
