import {
    CLINICAL_CIPHER_PREFIX,
    type ClinicalCipher,
    isEncryptedClinicalValue,
} from '@domain/@shared/crypto/clinical-cipher';
import type {ClinicId} from '@domain/clinic/entities';
import {open, seal} from '@infrastructure/crypto/aes-gcm';
import type {ClinicDataKeyStore} from '@infrastructure/crypto/clinic-data-key.store';

/** `ClinicalCipher` com AES-256-GCM e a chave de dados da clínica. */
export class AesGcmClinicalCipher implements ClinicalCipher {
    constructor(private readonly keys: ClinicDataKeyStore) {}

    async encrypt(clinicId: ClinicId, aad: string, value: string): Promise<string> {
        const clinic = clinicId.toString();
        const {id, key} = await this.keys.activeKey(clinic);
        const sealed = seal(key, Buffer.from(value, 'utf8'), fieldAad(clinic, aad));

        return `${CLINICAL_CIPHER_PREFIX}${id}:${sealed.iv}:${sealed.ciphertext}:${sealed.tag}`;
    }

    async decrypt(clinicId: ClinicId, aad: string, value: string): Promise<string> {
        if (!isEncryptedClinicalValue(value)) return value;

        const [keyId, iv, ciphertext, tag, ...rest] = value.slice(CLINICAL_CIPHER_PREFIX.length).split(':');

        if (keyId === undefined || iv === undefined || ciphertext === undefined || tag === undefined || rest.length) {
            throw new Error('Malformed encrypted clinical value.');
        }

        const clinic = clinicId.toString();
        const key = await this.keys.keyById(clinic, keyId);

        return open(key, {iv, ciphertext, tag}, fieldAad(clinic, aad)).toString('utf8');
    }
}

function fieldAad(clinicId: string, aad: string): string {
    return `${clinicId}:${aad}`;
}
