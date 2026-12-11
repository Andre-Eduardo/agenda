import {toZonedParts} from '@domain/@shared/utils';
import {RecoveryQueue} from '@domain/recovery/entities';

function firstName(name: string): string {
    return name.trim().split(/\s+/).at(0) ?? name;
}

/** Mensagem pronta de cada fila (F10). A recepção pode editar antes de enviar. */
export function recoveryMessage(
    queue: RecoveryQueue,
    patientName: string,
    referenceAt: Date,
    timeZone?: string
): string {
    const name = firstName(patientName);

    if (queue === RecoveryQueue.NO_SHOW) {
        return `Olá, ${name}! Sentimos sua falta na última consulta. Quer remarcar? Responda esta mensagem que encontramos um horário para você.`;
    }

    if (queue === RecoveryQueue.OVERDUE_RETURN) {
        return `Olá, ${name}! Está na hora do seu retorno. Quer que a gente agende? Responda esta mensagem com o melhor dia para você.`;
    }

    const {date, time} = toZonedParts(referenceAt, timeZone);
    const [, month, day] = date.split('-');

    return `Olá, ${name}! Sua consulta é no dia ${day}/${month} às ${time}. Pode confirmar sua presença respondendo esta mensagem?`;
}
