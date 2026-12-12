# F22 — Sigilo por autor e tipos de registro do CFP na psicologia

**Status:** ✅ Concluída · **Esforço:** médio · **Depende de:** F15 · **Referência:** SensPsi (registro criptografado, imutável, lido só por quem escreveu, nem pelo administrador; tipos da Resolução CFP nº 01/2009: anamnese, evolução, encaminhamento/encerramento, documento emitido)

## Objetivo
O prontuário psicológico tem regras próprias de sigilo. Na clínica multiprofissional, o médico e o
fisioterapeuta não devem ler as sessões de psicologia, e o administrador também não, salvo
liberação explícita.

## Estado atual no agenda
- Acesso por paciente (`ClinicPatientAccess`) e exceções por registro (`DocumentPermission` com
  `canView`), aplicados em `PatientAccessChecker.recordVisibility`
  (`application/clinic-patient-access/services/patient-access-checker.service.ts`).
- OWNER e ADMIN leem tudo do paciente a que têm acesso.
- Registros assinados ficam imutáveis, com adendo (`docs/record-signatures.md`).

## O que fazer

### Regra de sigilo
1. `Record.confidentiality`: `STANDARD` ou `AUTHOR_ONLY`. Registros criados por profissional com
   perfil `confidentialByDefault` (PSYCHOLOGY) nascem `AUTHOR_ONLY`.
2. `AUTHOR_ONLY` é legível só pelo `responsibleProfessionalId`, **inclusive para OWNER e ADMIN**,
   salvo `DocumentPermission(canView = true)` concedida pelo próprio autor (ex.: supervisão,
   substituição). O suporte global também não lê.
3. Aplicar a regra em todos os caminhos de leitura: busca de registros, detalhe, relatórios de
   prontuário, exportações, **contexto da IA** (`clinical-chat`, `agent`, `knowledge-base`),
   `FormFieldIndex` e formulários vinculados.
4. Para os demais profissionais, o registro aparece só como "Sessão de psicologia em dd/mm
   (conteúdo sigiloso)", para não esconder que houve atendimento.
5. Auditoria: toda leitura de `AUTHOR_ONLY` e toda concessão de acesso grava no audit log.

### Tipos de registro do CFP
- No perfil PSYCHOLOGY, `recordKinds`: `ANAMNESIS`, `SESSION_EVOLUTION`,
  `REFERRAL_OR_CLOSURE`, `ISSUED_DOCUMENT`, `OTHER`. Para as outras profissões o campo segue os
  `AttendanceType` atuais. Conferir a Resolução CFP nº 01/2009 vigente.
- Anamnese com roteiro pronto (template de F16).

### Migração
- Registros existentes de profissionais que viram PSYCHOLOGY: decidir com o DPO se passam para
  `AUTHOR_ONLY` (recomendado) e registrar a decisão em `docs/lgpd-inventario-dados.md`.

### Testes
- BDD da matriz: autor lê; outro profissional, ADMIN, OWNER e suporte não leem; leitura liberada
  por concessão; IA não recebe o conteúdo.
- Unitários do filtro em cada repositório de leitura.

## Critérios de aceite
- Nenhum endpoint devolve o texto de um registro `AUTHOR_ONLY` para quem não é o autor sem concessão.

## Como ficou (implementação)
- `Record.confidentiality` (`STANDARD` | `AUTHOR_ONLY`) e `Record.recordKind` (tipos do CFP), com a
  migração `20261211020000_record_confidentiality`. O sigilo não muda depois de criado (não há
  rebaixamento).
- Nasce `AUTHOR_ONLY` todo registro cujo profissional responsável tem perfil `confidentialByDefault`
  (psicologia), venha da tela, da aprovação de importação ou do rascunho do agente
  (`recordConfidentialityFor`). As outras profissões podem escolher "Sigiloso (só eu leio)" na nova
  evolução.
- "Autor" é quem criou o registro (`createdByMemberId`), o mesmo critério do escopo de autoria que já
  valia para todas as evoluções. Regras em `RecordAuthorAccess`:
  - autor lê, edita, assina, reabre e apaga; OWNER, ADMIN, SUPER_ADMIN e suporte não fazem nada disso
    em `AUTHOR_ONLY` (o SUPER_ADMIN segue lendo os `STANDARD`);
  - só o autor libera a leitura: `POST /records/:id/access-grants` (`memberId`, `canView`, `reason`)
    e `GET /records/:id/access-grants`. Quem recebe só lê. A concessão vale apenas para
    `AUTHOR_ONLY`; nos `STANDARD` continua a decisão da matriz RBAC (concessão não amplia a
    autoria). O `POST /document-permissions` do gestor recusa liberar leitura de registro sigiloso
    (só retira);
  - toda leitura de `AUTHOR_ONLY` (pelo autor ou por concessão) e toda concessão ou retirada grava no
    audit log com recurso `ConfidentialRecord` e ação `CONFIDENTIAL_RECORD:READ`, `:READ_BY_GRANT`,
    `:GRANT` ou `:REVOKE`.
- Placeholder: na busca, o único leitor que alcança registro sigiloso alheio é o SUPER_ADMIN; ele
  recebe o registro com `redacted: true`, sem texto, anexos e etiquetas, e título "Sessão de
  psicologia em dd/mm (conteúdo sigiloso)" (rótulo `confidentialRecordLabel` do perfil). Os demais
  profissionais já não viam evoluções de outros autores antes do F22, então não recebem placeholder;
  o atendimento continua visível na agenda.
- IA: o contexto do chat clínico (`BuildPatientContextService`, que alimenta snapshot e chunks) e as
  ferramentas do agente `list_patient_records` e `get_record` filtram `STANDARD`, inclusive para o
  próprio autor, porque o contexto e os chunks são por paciente e servem a qualquer membro. A
  migração apaga chunks já indexados de registros sigilosos e marca o snapshot desses pacientes como
  `STALE`. `get_record` também passou a conferir a clínica.
- Perfil PSYCHOLOGY v2: `recordKinds` com rótulos (Anamnese, Evolução da sessão, Encaminhamento ou
  encerramento, Documento emitido, Outro registro) e `confidentialRecordLabel`. Tipo fora do perfil
  é recusado (400 `RECORD_KIND_NOT_ALLOWED_FOR_PROFESSION`).
- `GET /clinic-members/directory` (`professional:view`): colegas ativos com nome e papéis, para o
  autor escolher a quem liberar.
- Web: nova evolução mostra "Tipo de registro" (quando o perfil tem tipos) e "Sigilo"; lista do
  paciente mostra o selo "Sigiloso" e o placeholder sem link; detalhe mostra o selo e, para o autor,
  o bloco "Quem pode ler este registro" (liberar e retirar).
- Migração dos registros antigos: decisão em `docs/lgpd-inventario-dados.md` (seção 5.1).

### Depois do F22: existência visível para quem acessa o prontuário (12/2026)
- O item 4 do plano ("para os demais profissionais, o registro aparece só como placeholder") passou a
  valer para todos com acesso ao prontuário, e para as evoluções comuns também: a lista mostra data,
  autor e tipo de toda evolução, e só o autor lê o conteúdo. Detalhes em `docs/rbac-matrix.md`
  (v0.7.0) e `docs/historico-do-paciente.md`.

### Pendências
- Formulários e `FormFieldIndex` aplicados por psicólogo (ex.: PHQ-9) não ficaram sigilosos: o
  formulário é entidade própria, sem `confidentiality`. Fica para quando formulário vinculado a
  registro herdar o sigilo.
- `Event.payload` (F-11 do inventário LGPD) continua gravando o texto do registro, inclusive
  sigiloso. Nenhuma leitura de aplicação usa a tabela, mas a minimização segue pendente (L3-02).
- Anamnese com roteiro pronto (template F16) não foi criada; o tipo `ANAMNESIS` já existe.
- Sem criptografia em repouso (F25).

