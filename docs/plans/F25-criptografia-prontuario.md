# F25 — Criptografia do texto clínico em repouso

**Status:** ⏳ Pendente · **Esforço:** alto · **Referência:** SensPsi (prontuário com AES-256-GCM e chave própria `RECORDS_ENCRYPTION_KEY`; adulteração detectada pela tag do GCM)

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
