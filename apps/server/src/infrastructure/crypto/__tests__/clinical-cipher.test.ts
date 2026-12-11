import type {PrismaClient} from '@prisma/client';
import {mockDeep} from 'jest-mock-extended';
import {clinicalAad} from '@domain/@shared/crypto/clinical-cipher';
import {ClinicId} from '@domain/clinic/entities';
import {open, seal} from '@infrastructure/crypto/aes-gcm';
import {AesGcmClinicalCipher} from '@infrastructure/crypto/aes-gcm-clinical.cipher';
import {ClinicDataKeyStore} from '@infrastructure/crypto/clinic-data-key.store';
import {transformClinicalFields} from '@infrastructure/crypto/clinical-fields';
import {buildKeyring, type Keyring} from '@infrastructure/crypto/keyring';

type KeyRow = {
    id: string;
    clinicId: string;
    version: number;
    kekId: string;
    wrappedKey: string;
    createdAt: Date;
    updatedAt: Date;
};

/** Banco em memória só com a tabela de chaves. */
function fakePrisma(rows: KeyRow[]) {
    const prisma = mockDeep<PrismaClient>();
    const byClinic = (clinicId: unknown) => rows.filter((row) => row.clinicId === clinicId);

    prisma.clinicDataKey.findFirst.mockImplementation(((args: {where: {clinicId: string; id?: string}}) =>
        Promise.resolve(
            byClinic(args.where.clinicId)
                .filter((row) => args.where.id === undefined || row.id === args.where.id)
                .toSorted((a, b) => b.version - a.version)[0] ?? null
        )) as never);
    prisma.clinicDataKey.createMany.mockImplementation(((args: {data: KeyRow[]}) => {
        for (const row of args.data) {
            if (!rows.some((other) => other.clinicId === row.clinicId && other.version === row.version)) rows.push(row);
        }

        return Promise.resolve({count: 1});
    }) as never);
    prisma.clinicDataKey.findMany.mockImplementation(((args: {where: {kekId: {not: string}}}) =>
        Promise.resolve(rows.filter((row) => row.kekId !== args.where.kekId.not))) as never);
    prisma.clinicDataKey.update.mockImplementation(((args: {where: {id: string}; data: Partial<KeyRow>}) => {
        const row = rows.find((candidate) => candidate.id === args.where.id);

        if (row) Object.assign(row, args.data);

        return Promise.resolve(row);
    }) as never);

    return prisma;
}

const kek = (byte: number) => Buffer.alloc(32, byte).toString('base64');

describe('Clinical data encryption', () => {
    const clinicId = ClinicId.generate();
    const otherClinicId = ClinicId.generate();
    let rows: KeyRow[];
    let keyring: Keyring;
    let cipher: AesGcmClinicalCipher;

    beforeEach(() => {
        rows = [];
        keyring = buildKeyring({kek: kek(1), kekId: 'k1'});
        cipher = new AesGcmClinicalCipher(new ClinicDataKeyStore(fakePrisma(rows), keyring));
    });

    describe('AES-GCM', () => {
        const key = Buffer.alloc(32, 9);

        it('round-trips and detects tampering or a wrong context', () => {
            const sealed = seal(key, Buffer.from('dor de cabeça'), 'ctx');

            expect(open(key, sealed, 'ctx').toString()).toBe('dor de cabeça');
            expect(() => open(key, sealed, 'other')).toThrow();

            const tampered = {...sealed, ciphertext: Buffer.from('x'.repeat(14)).toString('base64')};

            expect(() => open(key, tampered, 'ctx')).toThrow();
        });

        it('uses a fresh IV each time', () => {
            expect(seal(key, Buffer.from('a'), 'ctx').iv).not.toBe(seal(key, Buffer.from('a'), 'ctx').iv);
        });
    });

    it('encrypts with a key created once per clinic and decrypts back', async () => {
        const aad = clinicalAad('record', 'r1', 'subjective');
        const [first, second] = await Promise.all([
            cipher.encrypt(clinicId, aad, 'Paciente relata dor'),
            cipher.encrypt(clinicId, aad, 'Outra nota'),
        ]);

        expect(first).toMatch(/^v1:[0-9a-f-]{36}:/);
        expect(first).not.toContain('dor');
        expect(rows).toHaveLength(1);
        expect(rows[0]?.wrappedKey).not.toContain(kek(1));
        await expect(cipher.decrypt(clinicId, aad, first)).resolves.toBe('Paciente relata dor');
        await expect(cipher.decrypt(clinicId, aad, second)).resolves.toBe('Outra nota');
    });

    it('fails when the value is moved to another row, field or clinic', async () => {
        const value = await cipher.encrypt(clinicId, clinicalAad('record', 'r1', 'plan'), 'Retorno em 15 dias');

        await expect(cipher.decrypt(clinicId, clinicalAad('record', 'r2', 'plan'), value)).rejects.toThrow();
        await expect(cipher.decrypt(clinicId, clinicalAad('record', 'r1', 'assessment'), value)).rejects.toThrow();
        await expect(cipher.decrypt(otherClinicId, clinicalAad('record', 'r1', 'plan'), value)).rejects.toThrow();
    });

    it('reads values written before encryption as they are', async () => {
        await expect(cipher.decrypt(clinicId, 'record:r1:plan', 'texto antigo')).resolves.toBe('texto antigo');
    });

    it('keeps the data readable after the master key is rotated', async () => {
        const aad = clinicalAad('record', 'r1', 'plan');
        const value = await cipher.encrypt(clinicId, aad, 'Sigiloso');
        const rotated = buildKeyring({kek: kek(2), kekId: 'k2', previousKeks: `k1=${kek(1)}`});
        const store = new ClinicDataKeyStore(fakePrisma(rows), rotated);

        await expect(store.rewrapAll(false)).resolves.toBe(1);
        expect(rows[0]?.kekId).toBe('k2');

        const onlyNew = new ClinicDataKeyStore(fakePrisma(rows), buildKeyring({kek: kek(2), kekId: 'k2'}));

        await expect(new AesGcmClinicalCipher(onlyNew).decrypt(clinicId, aad, value)).resolves.toBe('Sigiloso');
    });

    it('cannot read the data without the master key', async () => {
        const aad = clinicalAad('record', 'r1', 'plan');
        const value = await cipher.encrypt(clinicId, aad, 'Sigiloso');
        const wrong = new ClinicDataKeyStore(fakePrisma(rows), buildKeyring({kek: kek(3), kekId: 'k1'}));

        await expect(new AesGcmClinicalCipher(wrong).decrypt(clinicId, aad, value)).rejects.toThrow();
    });

    it('transforms only the chosen text fields of a row', async () => {
        const row = {id: 'r1', title: 'Consulta', plan: null, count: 3};
        const encrypted = await transformClinicalFields(cipher, 'encrypt', clinicId, 'record', 'r1', row, [
            'title',
            'plan',
        ]);

        expect(encrypted.title).toMatch(/^v1:/);
        expect(encrypted.plan).toBeNull();
        expect(encrypted.count).toBe(3);
        await expect(
            transformClinicalFields(cipher, 'decrypt', clinicId, 'record', 'r1', encrypted, ['title', 'plan'])
        ).resolves.toEqual(row);
    });
});
