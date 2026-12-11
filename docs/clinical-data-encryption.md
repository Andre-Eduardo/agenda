# Cifra do texto clínico em repouso (F25)

O texto livre do prontuário é gravado cifrado. Quem tiver acesso ao banco ou a um dump vê só
`v1:...`; a aplicação decifra ao ler e devolve o texto normalmente pela API.

## Como funciona

- **Envelope encryption.** Cada clínica tem uma chave de dados (DEK, 32 bytes aleatórios) na
  tabela `clinic_data_key`. A DEK fica gravada cifrada pela chave mestra (KEK) da aplicação,
  `CLINICAL_DATA_KEK`. A KEK nunca vai para o banco.
- **Algoritmo.** AES-256-GCM com IV aleatório de 12 bytes por valor. A tag do GCM detecta qualquer
  alteração do texto cifrado.
- **Formato do campo.** `v1:<id da DEK>:<iv>:<texto cifrado>:<tag>` (base64).
- **Dados associados (AAD).** `clinicId:tabela:id da linha:campo`. Copiar o valor cifrado para
  outra linha, outro campo ou outra clínica faz a leitura falhar.
- **Onde cifra.** No repositório Prisma (`RecordPrismaRepository`), antes de gravar e depois de
  ler; o domínio e os mappers continuam vendo texto. O port é `ClinicalCipher`
  (`domain/@shared/crypto`), a implementação fica em `infrastructure/crypto`.
- **Cache.** As DEKs abertas ficam em memória no processo. A DEK é criada fora da transação da
  requisição, para não sumir se a transação for desfeita depois de cifrar algo com ela.
- **Leitura de dados antigos.** Valor sem o prefixo `v1:` é lido como está. Isso permite migrar
  com a aplicação no ar.

### Campos cifrados

| Tabela | Campos |
| --- | --- |
| `record` | `title`, `description`, `subjective`, `objective`, `assessment`, `plan`, `free_notes` |

Ficam em claro os metadados (datas, tipo de atendimento, situação clínica, tags de conduta,
vínculos). As demais tabelas com texto clínico estão listadas em "Pendências".

### Busca por termo

`GET /records?term=` não consegue procurar no banco. O repositório aplica os outros filtros no
banco, decifra os registros mais recentes (até `RECORD_TERM_SCAN_LIMIT`, 2000) e procura o termo
na descrição, sem diferenciar maiúsculas. Registros mais antigos que esse limite não aparecem na
busca por termo.

## Configuração

| Variável | Conteúdo |
| --- | --- |
| `CLINICAL_DATA_KEK` | KEK atual, 32 bytes em base64 (`openssl rand -base64 32`). Obrigatória em produção. |
| `CLINICAL_DATA_KEK_ID` | Identificador da KEK atual (padrão `k1`). Fica gravado junto de cada DEK. |
| `CLINICAL_DATA_PREVIOUS_KEKS` | KEKs antigas durante a rotação: `id=base64,id=base64`. |

Em produção o servidor não sobe sem `CLINICAL_DATA_KEK` válida. Fora de produção, sem a
variável, usa uma chave fixa só para desenvolvimento e testes.

Guarde a KEK no gerenciador de segredos, separada do banco e dos backups. **Sem a KEK (e as
antigas que ainda constem em `clinic_data_key.kek_id`) o texto do prontuário não pode ser lido,
nem a partir de backup.**

## Migração dos dados existentes

Rode depois do deploy (a aplicação já lê os dois formatos):

```sh
pnpm -F @agenda-app/server clinical-data:encrypt --dry-run   # conta o que seria cifrado
pnpm -F @agenda-app/server clinical-data:encrypt             # cifra em lotes (--batch=500)
pnpm -F @agenda-app/server clinical-data:verify              # o que falta + decifra uma amostra (--sample=200)
```

- É idempotente e retomável: só pega campos ainda sem o prefixo `v1:`. Pode ser interrompido e
  rodado de novo.
- Só grava se o texto não mudou desde a leitura; uma edição concorrente já grava cifrado.
- O `--dry-run` não altera registros, mas cria a DEK das clínicas que ainda não têm uma.
- Rode primeiro em homologação com cópia de produção e confira com `verify`.

## Rotação da chave mestra

1. Gere a nova KEK. Configure `CLINICAL_DATA_KEK` com ela, troque `CLINICAL_DATA_KEK_ID`
   (por exemplo `k2`) e liste a antiga em `CLINICAL_DATA_PREVIOUS_KEKS=k1=<antiga>`.
2. Faça o deploy. DEKs novas já usam a KEK nova; as antigas continuam legíveis.
3. Rode `pnpm -F @agenda-app/server clinical-data:rewrap-keys` (aceita `--dry-run`). Ele recifra
   só as DEKs; os dados não são tocados.
4. Confira com `clinical-data:verify`. Mantenha a KEK antiga guardada enquanto existirem backups
   feitos antes do passo 3, e então remova-a de `CLINICAL_DATA_PREVIOUS_KEKS`.

## Perda ou vazamento de chave

- **KEK perdida:** o texto cifrado não pode ser recuperado. Restaure a KEK a partir do
  gerenciador de segredos. Não há recuperação sem ela; por isso a cópia separada é obrigatória.
- **KEK vazada:** faça a rotação acima imediatamente. Quem tiver a KEK antiga **e** uma cópia da
  tabela `clinic_data_key` anterior à rotação ainda consegue abrir as DEKs daquela época; se o
  banco também vazou, trate como incidente de dados (`docs/lgpd-inventario-dados.md`) e planeje a
  troca das DEKs (recifrar os dados), que ainda não tem script.

## Pendências

- Outras tabelas com texto clínico ainda em claro: `draft_evolution`, `patient_form`
  (`response_json`/`computed_json`), `form_field_index`, `clinical_document`,
  `knowledge_chunk`/`patient_context_chunk` (texto dos trechos indexados para a IA), triagem e
  anexos importados. Seguem o mesmo padrão (`transformClinicalFields` no repositório), decidindo
  campo a campo o que precisa continuar indexável.
- KMS (AWS) como fonte da KEK: hoje a KEK vem de variável de ambiente.
- Troca das DEKs (recifrar dados) e teste de carga de listagem.
