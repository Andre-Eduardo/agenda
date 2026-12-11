import {type ClinicalCipher, clinicalAad} from '@domain/@shared/crypto/clinical-cipher';
import type {ClinicId} from '@domain/clinic/entities';

type Direction = 'encrypt' | 'decrypt';

/**
 * Cifra ou decifra os campos de texto `fields` de uma linha (`table` + `id`), deixando os demais
 * como estão. Campos nulos continuam nulos.
 */
export async function transformClinicalFields<T extends object, K extends keyof T & string>(
    cipher: ClinicalCipher,
    direction: Direction,
    clinicId: ClinicId,
    table: string,
    id: string,
    row: T,
    fields: readonly K[]
): Promise<T> {
    const result = {...row};

    await Promise.all(
        fields.map(async (field) => {
            const value = row[field];

            if (typeof value !== 'string') return;

            const aad = clinicalAad(table, id, field);
            const next =
                direction === 'encrypt'
                    ? await cipher.encrypt(clinicId, aad, value)
                    : await cipher.decrypt(clinicId, aad, value);

            Object.assign(result, {[field]: next});
        })
    );

    return result;
}
