/** Nome da profissão para listas do paciente (evoluções e histórico de atendimentos). */
const PROFESSION_LABELS: Record<string, string> = {
    MEDICINE: 'Medicina',
    PHYSIOTHERAPY: 'Fisioterapia',
    PSYCHOLOGY: 'Psicologia',
    NUTRITION: 'Nutrição',
    NURSING: 'Enfermagem',
    OTHER: 'Outra profissão',
};

export function professionLabel(kind: string | null | undefined): string | null {
    return kind ? (PROFESSION_LABELS[kind] ?? null) : null;
}
