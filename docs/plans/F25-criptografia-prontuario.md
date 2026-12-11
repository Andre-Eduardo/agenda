# F25 — Criptografia do texto clínico em repouso

**Status:** 🚧 Em andamento (fase 1: [#50](https://github.com/Andre-Eduardo/agenda/pull/50)) · **Esforço:** alto · **Referência:** SensPsi (prontuário com AES-256-GCM e chave própria `RECORDS_ENCRYPTION_KEY`; adulteração detectada pela tag do GCM)

## Objetivo
Mesmo com acesso ao banco ou a um backup, o texto clínico não pode ser lido sem a chave.

## Estado atual no agenda
- Texto clínico em claro: `Record` (`description`, `subjective`, `objective`, `assessment`,
  `plan`, `freeNotes`, `title`), `PatientForm.responseJson`/`computedJson`, `FormFieldIndex`,
  triagem, rascunhos de IA (`DraftEvolution`), `KnowledgeChunk`, documentos clínicos.
- Disco e backups: `docs/backup-restore-runbook.md`.

## O que fazer

### Desenho
1. **Envelope encryption**: uma DEK (chave de dados) por clínica, cifrada por uma KEK vinda de KMS
   (AWS KMS, já que o projeto usa AWS) ou de `CLINICAL_DATA_KEK` em ambientes sem KMS.
2. Formato do campo: `v1:<keyId>:<iv>:<ciphertext>:<tag>` (AES-256-GCM), com `clinicId` e id do
   registro como AAD para impedir troca de conteúdo entre linhas.
3. Port `ClinicalCipher` no domínio; implementação em `infrastructure/crypto`. A cifra acontece no
   mapper Prisma ↔ domínio (sem casts, seguindo `docs/type-safety-patterns.md`).
4. Cache das DEKs em memória com TTL; rotação da KEK sem recifrar os dados (só as DEKs).

### O que muda de comportamento
- **Busca textual** no conteúdo cifrado deixa de funcionar. Levantar todos os usos (busca de
  registros, IA, `FormFieldIndex`) e decidir campo a campo: manter em claro só metadados e valores
  numéricos de escalas; texto livre cifrado.
- **IA e embeddings**: `KnowledgeChunk` guarda texto; cifrar o texto e manter o vetor (avaliar o
  risco de inversão de embedding com o DPO).
- Relatórios e exportações decifram na aplicação.

### Migração
- Script idempotente em lotes, com flag por linha (`encryptionVersion`), retomável, com dry-run e
  verificação por amostragem. Rodar primeiro em homologação com cópia de produção.
- Runbook novo para perda de chave e rotação; atualizar `docs/backup-restore-runbook.md`
  (o backup só serve com acesso à KEK).

### Testes
- Unitários da cifra (ida e volta, adulteração detectada, AAD errado falha).
- BDD: criar e ler registro, formulário e documento com a cifra ligada; leitura direta no banco não
  contém o texto.
- Teste de carga simples: listagem de 100 registros sem degradação perceptível.

## Critérios de aceite
- Nenhum texto clínico livre aparece em claro no banco ou no dump.
- Sem a KEK, a aplicação não sobe em produção (validação em `EnvConfigService`).

## Riscos
Perda da chave = perda do prontuário. Implementar depois de F22, para definir junto quais campos
são sigilosos e quais podem ficar indexáveis.

## Como ficou (fase 1, PR #50)

Detalhes de operação em [`docs/clinical-data-encryption.md`](../clinical-data-encryption.md).

- **Chaves:** tabela `clinic_data_key` (migration `20261211140000_clinic_data_key`) com uma DEK
  por clínica, versionada e cifrada pela KEK `CLINICAL_DATA_KEK` (`CLINICAL_DATA_KEK_ID`,
  `CLINICAL_DATA_PREVIOUS_KEKS` para rotação). Produção não sobe sem a KEK (`EnvConfigService`).
- **Cifra:** AES-256-GCM, formato `v1:<dek>:<iv>:<ct>:<tag>`, AAD
  `clinicId:tabela:id:campo`. Port `ClinicalCipher` no domínio; `AesGcmClinicalCipher`,
  `ClinicDataKeyStore` e `transformClinicalFields` em `infrastructure/crypto`.
- **Prontuário:** `RecordPrismaRepository` cifra `title`, `description`, `subjective`,
  `objective`, `assessment`, `plan` e `freeNotes` ao gravar e decifra ao ler. Valores antigos em
  claro continuam legíveis.
- **Busca por termo:** feita na aplicação sobre os 2000 registros mais recentes que passam pelos
  outros filtros.
- **Migração e rotação:** `clinical-data:encrypt` (lotes, idempotente, retomável, `--dry-run`),
  `clinical-data:verify` (amostra) e `clinical-data:rewrap-keys`.
- **Testes:** unitários da cifra (ida e volta, adulteração, AAD errado, outra clínica, rotação,
  KEK errada, valor legado) e da configuração de produção; BDD
  `test/features/record/encryption.feature` (banco só com texto cifrado, atualização, busca por
  termo, registro legado).
- Runbooks: `docs/backup-restore-runbook.md` e `docs/deploy-producao.md` citam a KEK.

## Desvios e pendências

- Esta fase cobre só a tabela `record`. Ficam para as próximas fases: rascunhos de IA
  (`DraftEvolution`), formulários (`PatientForm`, `FormFieldIndex`), documentos clínicos,
  trechos da IA (`KnowledgeChunk`, `PatientContextChunk`) e triagem. Por isso a feature segue
  "em andamento" no roadmap.
- A KEK vem de variável de ambiente; KMS ficou para depois.
- Sem coluna `encryptionVersion`: o prefixo `v1:` marca o que já foi cifrado.
- Teste de carga de listagem e troca das DEKs (recifrar dados) não foram feitos.

