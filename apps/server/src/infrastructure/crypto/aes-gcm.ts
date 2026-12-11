import {createCipheriv, createDecipheriv, randomBytes} from 'crypto';

export const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const ALGORITHM = 'aes-256-gcm';

export type Sealed = {iv: string; ciphertext: string; tag: string};

/** AES-256-GCM com `aad`; tudo em base64. */
export function seal(key: Buffer, plaintext: Buffer, aad: string): Sealed {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv, {authTagLength: TAG_BYTES});

    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);

    return {
        iv: iv.toString('base64'),
        ciphertext: ciphertext.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
    };
}

/** Abre o que `seal` fechou; lança erro se a chave, o `aad` ou o conteúdo não baterem. */
export function open(key: Buffer, sealed: Sealed, aad: string): Buffer {
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(sealed.iv, 'base64'), {authTagLength: TAG_BYTES});

    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(Buffer.from(sealed.tag, 'base64'));

    return Buffer.concat([decipher.update(Buffer.from(sealed.ciphertext, 'base64')), decipher.final()]);
}

export function packSealed(sealed: Sealed): string {
    return `${sealed.iv}:${sealed.ciphertext}:${sealed.tag}`;
}

export function unpackSealed(packed: string): Sealed {
    const [iv, ciphertext, tag, ...rest] = packed.split(':');

    if (iv === undefined || ciphertext === undefined || tag === undefined || rest.length > 0) {
        throw new Error('Malformed sealed value.');
    }

    return {iv, ciphertext, tag};
}
