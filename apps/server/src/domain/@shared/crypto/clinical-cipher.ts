import type {ClinicId} from '@domain/clinic/entities';

/**
 * Cifra do texto clínico em repouso (F25). O texto livre do prontuário é gravado cifrado com a
 * chave da clínica; o `aad` amarra o valor à linha e ao campo, então copiar o texto cifrado de um
 * registro ou de um campo para outro faz a leitura falhar.
 *
 * Valores gravados antes da cifra (sem o prefixo de versão) são lidos como estão, para que a
 * migração dos dados antigos possa rodar com a aplicação no ar.
 */
export interface ClinicalCipher {
    encrypt(clinicId: ClinicId, aad: string, value: string): Promise<string>;
    decrypt(clinicId: ClinicId, aad: string, value: string): Promise<string>;
}

export abstract class ClinicalCipher {}

/** Prefixo dos valores cifrados: `v1:<chave>:<iv>:<texto cifrado>:<tag>`. */
export const CLINICAL_CIPHER_PREFIX = 'v1:';

export function isEncryptedClinicalValue(value: string): boolean {
    return value.startsWith(CLINICAL_CIPHER_PREFIX);
}

/** Dados associados do campo `field` da linha `id` da tabela `table`. */
export function clinicalAad(table: string, id: string, field: string): string {
    return `${table}:${id}:${field}`;
}
