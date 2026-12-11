import {createHash} from 'crypto';
import {KEY_BYTES} from '@infrastructure/crypto/aes-gcm';

/** Chave mestra (KEK) que cifra as chaves de dados das clínicas. */
export type MasterKey = {id: string; key: Buffer};

export type Keyring = {
    /** KEK usada para cifrar chaves novas. */
    current: MasterKey;
    /** KEKs aceitas para abrir chaves antigas (rotação), incluindo a atual. */
    byId: Map<string, Buffer>;
};

export type KeyringConfig = {
    /** `CLINICAL_DATA_KEK`: 32 bytes em base64. */
    kek?: string;
    /** `CLINICAL_DATA_KEK_ID`. */
    kekId: string;
    /** `CLINICAL_DATA_PREVIOUS_KEKS`: `id=base64,id=base64`. */
    previousKeks?: string;
};

export const KEK_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

/** Chave fixa só para desenvolvimento e testes; produção exige `CLINICAL_DATA_KEK`. */
export const DEV_FALLBACK_KEK = createHash('sha256').update('agenda-dev-clinical-data-kek').digest('base64');

export function decodeKey(value: string): Buffer | null {
    const key = Buffer.from(value.trim(), 'base64');

    return key.length === KEY_BYTES ? key : null;
}

/** Problemas da configuração das chaves; lista vazia = válida. */
export function keyringProblems(config: KeyringConfig, requireKek: boolean): string[] {
    const problems: string[] = [];

    if (config.kek === undefined) {
        if (requireKek) problems.push('CLINICAL_DATA_KEK must be set in production.');
    } else if (decodeKey(config.kek) === null) {
        problems.push(`CLINICAL_DATA_KEK must be ${KEY_BYTES} random bytes encoded in base64.`);
    }

    if (!KEK_ID_PATTERN.test(config.kekId)) {
        problems.push('CLINICAL_DATA_KEK_ID must use only letters, digits, "-" and "_" (up to 32).');
    }

    for (const entry of splitPrevious(config.previousKeks)) {
        const [id, value] = entry;

        if (!KEK_ID_PATTERN.test(id) || decodeKey(value) === null) {
            problems.push('CLINICAL_DATA_PREVIOUS_KEKS must be a list of "id=base64key" separated by commas.');

            break;
        }
    }

    return problems;
}

export function buildKeyring(config: KeyringConfig): Keyring {
    const key = decodeKey(config.kek ?? DEV_FALLBACK_KEK);

    if (key === null) throw new Error('Invalid CLINICAL_DATA_KEK.');

    const byId = new Map<string, Buffer>();

    for (const [id, value] of splitPrevious(config.previousKeks)) {
        const previous = decodeKey(value);

        if (previous !== null) byId.set(id, previous);
    }

    byId.set(config.kekId, key);

    return {current: {id: config.kekId, key}, byId};
}

function splitPrevious(value: string | undefined): Array<[string, string]> {
    if (value === undefined || value.trim() === '') return [];

    return value.split(',').map((entry) => {
        const index = entry.indexOf('=');

        return index === -1 ? [entry.trim(), ''] : [entry.slice(0, index).trim(), entry.slice(index + 1).trim()];
    });
}
