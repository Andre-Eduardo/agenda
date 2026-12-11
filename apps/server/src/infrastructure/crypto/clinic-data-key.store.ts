import {randomBytes, randomUUID} from 'crypto';
import type {PrismaClient} from '@prisma/client';
import {KEY_BYTES, open, packSealed, seal, unpackSealed} from '@infrastructure/crypto/aes-gcm';
import type {Keyring} from '@infrastructure/crypto/keyring';

export type DataKey = {id: string; key: Buffer};

type KeyRow = {id: string; clinicId: string; version: number; kekId: string; wrappedKey: string};

/**
 * Chaves de dados (DEK) por clínica, guardadas cifradas pela chave mestra (KEK) e mantidas
 * abertas em memória. Usa o cliente Prisma raiz, fora de qualquer transação: uma chave criada
 * dentro de uma transação desfeita sumiria do banco e deixaria ilegível o que foi cifrado com ela.
 */
export class ClinicDataKeyStore {
    private readonly active = new Map<string, Promise<DataKey>>();
    private readonly opened = new Map<string, Promise<Buffer>>();

    constructor(
        private readonly prisma: PrismaClient,
        private readonly keyring: Keyring
    ) {}

    /** Chave usada para cifrar dados novos da clínica; cria a primeira se ainda não existir. */
    activeKey(clinicId: string): Promise<DataKey> {
        return this.memo(this.active, clinicId, () => this.loadOrCreateActive(clinicId));
    }

    /** Chave `id` da clínica, para ler um valor cifrado com ela. */
    keyById(clinicId: string, id: string): Promise<Buffer> {
        return this.memo(this.opened, `${clinicId}:${id}`, async () => {
            const row = await this.prisma.clinicDataKey.findFirst({where: {id, clinicId}});

            if (row === null) throw new Error(`Clinical data key ${id} not found for clinic ${clinicId}.`);

            return this.unwrap(row);
        });
    }

    /** Recifra as chaves de dados que ainda usam uma KEK antiga com a KEK atual. */
    async rewrapAll(dryRun: boolean): Promise<number> {
        const rows = await this.prisma.clinicDataKey.findMany({where: {kekId: {not: this.keyring.current.id}}});

        for (const row of rows) {
            const key = this.unwrap(row);

            if (!dryRun) {
                await this.prisma.clinicDataKey.update({
                    where: {id: row.id},
                    data: {
                        kekId: this.keyring.current.id,
                        wrappedKey: this.wrap(key, row.clinicId, row.id),
                        updatedAt: new Date(),
                    },
                });
            }
        }

        return rows.length;
    }

    private async loadOrCreateActive(clinicId: string): Promise<DataKey> {
        const existing = await this.latest(clinicId);

        if (existing !== null) return {id: existing.id, key: this.unwrap(existing)};

        const id = randomUUID();
        const key = randomBytes(KEY_BYTES);
        const now = new Date();

        // Duas instâncias podem criar ao mesmo tempo: a versão única deixa uma só vencer.
        await this.prisma.clinicDataKey.createMany({
            data: [
                {
                    id,
                    clinicId,
                    version: 1,
                    kekId: this.keyring.current.id,
                    wrappedKey: this.wrap(key, clinicId, id),
                    createdAt: now,
                    updatedAt: now,
                },
            ],
            skipDuplicates: true,
        });

        const created = await this.latest(clinicId);

        if (created === null) throw new Error(`Could not create the clinical data key of clinic ${clinicId}.`);

        return {id: created.id, key: this.unwrap(created)};
    }

    private latest(clinicId: string): Promise<KeyRow | null> {
        return this.prisma.clinicDataKey.findFirst({where: {clinicId}, orderBy: {version: 'desc'}});
    }

    private wrap(key: Buffer, clinicId: string, id: string): string {
        return packSealed(seal(this.keyring.current.key, key, wrapAad(clinicId, id)));
    }

    private unwrap(row: KeyRow): Buffer {
        const kek = this.keyring.byId.get(row.kekId);

        if (kek === undefined) throw new Error(`Master key ${row.kekId} is not configured.`);

        return open(kek, unpackSealed(row.wrappedKey), wrapAad(row.clinicId, row.id));
    }

    private memo<T>(cache: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
        const cached = cache.get(key);

        if (cached !== undefined) return cached;

        const promise = load();

        cache.set(key, promise);
        promise.catch(() => cache.delete(key));

        return promise;
    }
}

function wrapAad(clinicId: string, id: string): string {
    return `clinic_data_key:${clinicId}:${id}`;
}
