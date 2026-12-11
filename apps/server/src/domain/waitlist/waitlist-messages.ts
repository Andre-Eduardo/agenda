import {DEFAULT_CLINIC_TIME_ZONE, toZonedParts} from '@domain/@shared/utils';

/** Mensagem pronta da oferta de horário (F09). A recepção pode editar antes de enviar. */
export function waitlistOfferMessage(
    patientName: string,
    slotStart: Date,
    timeZone: string = DEFAULT_CLINIC_TIME_ZONE
): string {
    const name = patientName.trim().split(/\s+/).at(0) ?? patientName;
    const {date, time} = toZonedParts(slotStart, timeZone);
    const [, month, day] = date.split('-');

    return `Olá, ${name}! Abriu um horário no dia ${day}/${month} às ${time}. Quer ficar com ele? Responda esta mensagem; o horário fica com quem confirmar primeiro.`;
}
