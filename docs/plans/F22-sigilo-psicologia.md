# F22 — Sigilo por autor e tipos de registro do CFP na psicologia

**Status:** ⏳ Pendente · **Esforço:** médio · **Depende de:** F15 · **Referência:** SensPsi (registro criptografado, imutável, lido só por quem escreveu, nem pelo administrador; tipos da Resolução CFP nº 01/2009: anamnese, evolução, encaminhamento/encerramento, documento emitido)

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
