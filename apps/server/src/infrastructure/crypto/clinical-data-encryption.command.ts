/**
 * Cifra do texto clínico em repouso (F25): migração dos dados antigos e rotação da chave mestra.
 *
 * Uso:
 *   pnpm -F @agenda-app/server clinical-data:encrypt [--dry-run] [--batch=500]
 *   pnpm -F @agenda-app/server clinical-data:verify [--sample=200]
 *   pnpm -F @agenda-app/server clinical-data:rewrap-keys [--dry-run]
 *
 * - encrypt: idempotente e retomável. Processa em lotes os registros com texto ainda em claro
 *   (sem o prefixo `v1:`), cifra e grava só esses campos. Pode rodar com a aplicação no ar,
 *   que lê os dois formatos.
 * - verify: conta o que falta cifrar e decifra uma amostra aleatória para conferir as chaves.
 * - rewrap-keys: depois de trocar `CLINICAL_DATA_KEK`/`CLINICAL_DATA_KEK_ID` e listar a antiga
 *   em `CLINICAL_DATA_PREVIOUS_KEKS`, recifra as chaves das clínicas com a KEK nova. Os dados
 *   não são tocados.
 *
 * Usa as mesmas variáveis da aplicação (DATABASE_URL, NODE_ENV, CLINICAL_DATA_*).
 * Ver docs/clinical-data-encryption.md.
 */
/* eslint-disable no-console -- CLI command: progress goes to the terminal */
// eslint-disable-next-line import/no-unassigned-import -- required for NestJS decorators
import 'reflect-metadata';
import {Prisma, PrismaClient} from '@prisma/client';
import {CLINICAL_CIPHER_PREFIX, isEncryptedClinicalValue} from '@domain/@shared/crypto/clinical-cipher';
import {ClinicId} from '@domain/clinic/entities';
import {EnvConfigService} from '@infrastructure/config/env.config.service';
import {AesGcmClinicalCipher} from '@infrastructure/crypto/aes-gcm-clinical.cipher';
import {ClinicDataKeyStore} from '@infrastructure/crypto/clinic-data-key.store';
import {transformClinicalFields} from '@infrastructure/crypto/clinical-fields';
import {buildKeyring} from '@infrastructure/crypto/keyring';
import {RECORD_TEXT_FIELDS} from '@infrastructure/repository/record.prisma.repository';

type RecordTextField = (typeof RECORD_TEXT_FIELDS)[number];

function option(name: string, fallback: number): number {
    const raw = process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1];
    const value = raw === undefined ? fallback : Number(raw);

    if (!Number.isInteger(value) || value <= 0) throw new Error(`--${name} must be a positive integer.`);

    return value;
}

/** Registros com algum campo de texto preenchido e ainda em claro. */
function plaintextWhere(): Prisma.RecordWhereInput {
    return {
        OR: RECORD_TEXT_FIELDS.map((field) => ({
            AND: [{[field]: {not: null}}, {NOT: {[field]: {startsWith: CLINICAL_CIPHER_PREFIX}}}],
        })),
    };
}

async function encrypt(prisma: PrismaClient, keys: ClinicDataKeyStore, dryRun: boolean): Promise<void> {
    const cipher = new AesGcmClinicalCipher(keys);
    const batch = option('batch', 500);
    const total = await prisma.record.count({where: plaintextWhere()});
    let done = 0;
    let cursor: string | undefined;

    console.log(`[encrypt] ${total} record(s) with plaintext${dryRun ? ' (dry run)' : ''}.`);

    for (;;) {
        const rows = await prisma.record.findMany({
            where: {AND: [plaintextWhere(), cursor === undefined ? {} : {id: {gt: cursor}}]},
            orderBy: {id: 'asc'},
            take: batch,
        });

        if (rows.length === 0) break;

        for (const row of rows) {
            const pending = RECORD_TEXT_FIELDS.filter((field) => {
                const value = row[field];

                return typeof value === 'string' && !isEncryptedClinicalValue(value);
            });
            const encrypted = await transformClinicalFields(
                cipher,
                'encrypt',
                ClinicId.from(row.clinicId),
                'record',
                row.id,
                row,
                pending
            );
            const data: Partial<Record<RecordTextField, string | null>> = Object.fromEntries(
                pending.map((field) => [field, encrypted[field]])
            );

            if (!dryRun) {
                // Só grava se o texto não mudou desde a leitura (edição concorrente cifra sozinha).
                await prisma.record.updateMany({
                    where: {id: row.id, ...Object.fromEntries(pending.map((field) => [field, row[field]]))},
                    data,
                });
            }
        }

        done += rows.length;
        cursor = rows.at(-1)?.id;
        console.log(`[encrypt] ${done}/${total}`);
    }

    console.log(`[encrypt] finished: ${done} record(s)${dryRun ? ' would be' : ''} encrypted.`);
}

async function verify(prisma: PrismaClient, keys: ClinicDataKeyStore): Promise<void> {
    const cipher = new AesGcmClinicalCipher(keys);
    const sample = option('sample', 200);
    const remaining = await prisma.record.count({where: plaintextWhere()});
    const rows = await prisma.$queryRaw<Array<{id: string}>>`
        SELECT id::text AS id FROM record ORDER BY random() LIMIT ${sample}
    `;
    let failures = 0;

    for (const {id} of rows) {
        const row = await prisma.record.findUnique({where: {id}});

        if (row === null) continue;

        try {
            await transformClinicalFields(
                cipher,
                'decrypt',
                ClinicId.from(row.clinicId),
                'record',
                row.id,
                row,
                RECORD_TEXT_FIELDS
            );
        } catch {
            failures += 1;
            console.error(`[verify] record ${row.id} could not be decrypted.`);
        }
    }

    console.log(`[verify] ${remaining} record(s) still in plaintext; ${rows.length} sampled, ${failures} failure(s).`);

    if (failures > 0) process.exitCode = 1;
}

async function main(): Promise<void> {
    const [command] = process.argv.slice(2);
    const dryRun = process.argv.includes('--dry-run');
    const config = EnvConfigService.load();
    const prisma = new PrismaClient();
    const keys = new ClinicDataKeyStore(prisma, buildKeyring(config.clinicalData));

    try {
        if (command === 'encrypt') await encrypt(prisma, keys, dryRun);
        else if (command === 'verify') await verify(prisma, keys);
        else if (command === 'rewrap-keys') {
            const count = await keys.rewrapAll(dryRun);

            console.log(`[rewrap-keys] ${count} clinic key(s)${dryRun ? ' would be' : ''} re-encrypted.`);
        } else {
            throw new Error('Usage: clinical-data-encryption.ts encrypt|verify|rewrap-keys [--dry-run]');
        }
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});
