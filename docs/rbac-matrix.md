# Matriz RBAC da clínica — v0.7.0

**Estado:** v0.2.0 aprovada pelo solicitante em 2026-09-23; extensão v0.3.0 aguarda revisão do PR L3-02; extensão v0.4.0 (pacotes de IA) aguarda revisão; extensão v0.5.0 (conexão do WhatsApp da clínica, L2-02) aguarda revisão; extensão v0.6.0 (registro sigiloso, F22) aguarda revisão; extensão v0.7.0 (existência das evoluções e histórico de atendimentos) aguarda revisão.
**Referência:** L0-02 e L3-02, Sprint 0.

Esta tabela explicita o teto de capacidade de cada papel para as permissões de
`apps/server/src/domain/auth/permission.ts`. A implementação atual está em
`apps/server/src/domain/auth/authorizer/clinic-member-role.authorizer.ts`.
Cada célula lista as ações permitidas; `—` significa nenhuma. Ações não listadas
na célula são negadas. A L0-05 acrescenta permissões de gestão de acesso e
verificações de clínica e paciente às ações críticas.

## Regras de interpretação

- O membro precisa estar ativo na clínica. Sem membro ativo, o mapa da clínica
  não concede permissões.
- Papéis múltiplos somam permissões. `OWNER` e `ADMIN` recebem todas as
  permissões hoje registradas em `Permission.all()`; isso inclui permissões
  novas até que a política seja revista. Nenhum papel substitui as verificações
  de vínculo com clínica, paciente, documento ou agenda.
- O papel define apenas o teto funcional. Os endpoints de paciente,
  prontuário, agenda e documento clínico também consultam
  `ClinicPatientAccess`. A leitura de evoluções também verifica autoria e
  respeita `DocumentPermission` dentro desse escopo. Para agenda de terceiros, aplica-se
  `ProfessionalAgendaAccess`. As ações críticas verificam a clínica do recurso
  antes de ler ou gravar.
- `user:*` representa o catálogo de permissões no contexto da clínica. As
  permissões globais de perfil e inicialização são tratadas separadamente por
  `GlobalAuthorizer`; `SUPER_ADMIN` também está fora desta matriz.
- `clinic-member:create`, `clinic-patient-access:manage` e
  `document-permission:manage` protegem convites e concessões de acesso.
  Alteração,
  remoção e concessão granular de membros não têm permissão dedicada aqui;
  novos endpoints precisam definir essas ações antes de serem expostos.

## Permissões por recurso

| Recurso | OWNER | ADMIN | PROFESSIONAL | SECRETARY | VIEWER |
| --- | --- | --- | --- | --- | --- |
| agent-proposal | confirm, reject, view | confirm, reject, view | confirm, reject, view | — | — |
| agent | ask, view-metrics | ask, view-metrics | ask, view-metrics | — | — |
| ai-form | view-context | view-context | view-context | — | — |
| audit-log | view | view | — | — | — |
| appointment-payment | refund, register, update, view | refund, register, update, view | view | refund, register, update, view | — |
| appointment-reminder | dispatch, view | dispatch, view | — | — | — |
| appointment | call, cancel, checkin, create, delete, start, triage, update, view | call, cancel, checkin, create, delete, start, triage, update, view | call, cancel, checkin, create, start, update, view | call, cancel, checkin, create, start, triage, update, view | view |
| billing | view-clinic, view-member | view-clinic, view-member | — | — | — |
| clinic-license | — | — | — | — | — |
| clinic-member | create | create | — | — | — |
| clinic-module | assign, view | assign, view | — | — | — |
| clinic-patient-access | manage | manage | — | — | — |
| clinic-reminder-config | manage, view | manage, view | — | — | — |
| clinic | update | update | — | — | — |
| clinical-chat | create, delete, reindex, update, view | create, delete, reindex, update, view | create, update, view | — | — |
| clinical-document | cancel, create, generate, manage-templates, view | cancel, create, generate, manage-templates, view | create, generate, view | — | — |
| clinical-profile | update, view | update, view | update, view | view | view |
| draft-evolution | approve, update, view | approve, update, view | approve, update, view | — | — |
| document-permission | manage | manage | — | — | — |
| financial-account | manage, view | manage, view | — | view | — |
| cashier | operate, reconcile, view | operate, reconcile, view | — | operate, view | — |
| financial-entry | manage, settle, view | manage, settle, view | — | settle, view | — |
| payout | manage, view | manage, view | view | — | — |
| financial-report | view | view | — | — | — |
| clinic-report | view | view | — | — | — |
| form-template | create, delete, publish, update, view | create, delete, publish, update, view | view | — | — |
| imported-document | create, update, view | create, update, view | create, update, view | — | — |
| insurance-claim | update, view | update, view | view | update, view | — |
| insurance-plan | create, view | create, view | view | view | — |
| knowledge-base | ingest, search | ingest, search | search | — | — |
| member-block | create, delete, list | create, delete, list | create, delete, list | create, delete, list | — |
| package-plan | create, update, view | create, update, view | view | view | — |
| patient-alert | create, delete, update, view | create, delete, update, view | create, update, view | view | view |
| patient-call | configure, operate | configure, operate | operate | operate | — |
| patient-form | create, delete, update, view | create, delete, update, view | create, update, view | create, view | view |
| patient-insurance-enrollment | create, update, view | create, update, view | view | create, update, view | — |
| patient-package | sell, view | sell, view | view | sell, view | — |
| patient-subscription-plan | create, update, view | create, update, view | view | view | — |
| patient-subscription | cancel, subscribe, view | cancel, subscribe, view | view | cancel, subscribe, view | — |
| patient | create, delete, update, view | create, delete, update, view | create, update, view | create, update, view | view |
| payment | manage, view | manage, view | — | — | — |
| person | create, delete, update, view | create, delete, update, view | — | create, update, view | — |
| procedure | manage, override | manage, override | — | — | — |
| professional-agenda-access | grant, list, revoke | grant, list, revoke | — | — | — |
| professional | create, delete, update, view | create, delete, update, view | update, view | — | — |
| reception-task | update, view | update, view | — | update, view | — |
| recovery | manage, view | manage, view | — | manage, view | — |
| record | create, delete, update, view | create, delete, update, view | create, update, view | view | view |
| room | create, delete, update, view | create, delete, update, view | view | view | — |
| subscription | manage, view-clinic | manage, view-clinic | — | — | — |
| support-access | — | — | — | — | — |
| support-user | — | — | — | — | — |
| upload | prepare, upload | prepare, upload | prepare, upload | prepare, upload | — |
| user | change-password, create, delete, update, view, view-profile | change-password, create, delete, update, view, view-profile | — | — | — |
| waitlist | manage, view | manage, view | view | manage, view | — |
| working-hours | manage | manage | manage | manage | — |
| whatsapp | connect, create, delete, logout, view | connect, create, delete, logout, view | — | — | — |

## Decisões aprovadas

1. `SECRETARY` e `VIEWER` têm `record:view`, `clinical-profile:view`,
   `patient-alert:view` e `patient-form:view` no teto do papel. O acesso a cada
   paciente ou documento depende do controle granular adicional aplicado
   pela L0-05.
2. `PROFESSIONAL` vê dados de pagamento do atendimento, cobertura e planos do
   paciente, mas não registra recebimentos nem altera convênio.
3. `OWNER` e `ADMIN` recebem automaticamente cada nova permissão adicionada ao
   catálogo. Restrições para agir sobre o `OWNER` dependem das regras do caso de
   uso, já que o catálogo contém apenas `clinic-member:create`.

Qualquer mudança posterior nas decisões exige nova versão e revisão da tabela,
do mapa do domínio e do teste de correspondência.

## Acesso às consultas e evoluções no dashboard

A visão operacional usa `GET /api/v1/appointments/operational` com
`appointment:view` e o escopo de atendimento do paciente na clínica ativa.
A resposta traz os IDs da consulta e do paciente, início, fim, tipo e estado.
Os detalhes do paciente seguem a permissão `patient:view`.

O escopo clínico da evolução é aplicado antes da paginação e no acesso por ID
ou pelo histórico de emendas. São exigidos o papel `PROFESSIONAL`, a permissão
`record:view`, a autoria por `createdByMemberId` e o acesso clínico ao documento.
O superadmin pode consultar as evoluções dentro da clínica ativa autenticada.
Um vínculo de paciente ou uma concessão de documento a outro membro não amplia
o escopo de autoria. A autoria é obrigatória no banco.

## Revisão v0.6.0 (F22 — registro sigiloso)

Registro `AUTHOR_ONLY` (padrão da psicologia, opcional nas outras profissões):

1. Só o autor (`createdByMemberId`) lê, edita, assina, reabre e apaga. OWNER, ADMIN, SUPER_ADMIN e
   o suporte global não leem nem alteram. Na busca, o SUPER_ADMIN recebe só um placeholder
   (`redacted: true`, sem conteúdo).
2. Exceção à regra acima de "concessão não amplia a autoria": o **próprio autor** pode liberar a
   leitura de um registro `AUTHOR_ONLY` a outro membro (`POST /records/:id/access-grants`, com
   `record:view`). A liberação é só de leitura e é auditada. Nos registros `STANDARD` nada mudou.
3. O gestor (`document-permission:manage`) não libera leitura de registro sigiloso; só retira.
4. A IA (chat clínico, snapshot, chunks e ferramentas do agente) nunca recebe registro sigiloso.
5. `GET /clinic-members/directory` (`professional:view`) devolve nome e papéis dos colegas ativos,
   para escolher a quem liberar.

A aprovação desta revisão cabe à revisão do PR do F22.

## Revisão v0.3.0 (L3-02)

O novo `audit-log:view` permite consulta da trilha somente a OWNER e ADMIN da
clínica autenticada. A consulta sempre usa a clínica do ator, sem aceitar um ID
de clínica enviado pelo cliente. A aprovação desta ampliação da matriz cabe à
revisão do PR L3-02.

## Revisão v0.4.0 (pacotes de IA)

As funções de IA ganharam recursos próprios: `agent`, `agent-proposal`,
`knowledge-base`, `ai-form` e `draft-evolution`. Antes, o agente, as propostas e
a busca na base de conhecimento usavam `record:view`, o contexto de IA das fichas
usava `patient-form:view` e a pré-evolução usava `imported-document:*`.

1. Esta tabela é só o teto do papel. A permissão de IA só vale quando a clínica
   contratou o pacote correspondente e liberou aquele membro (`ModuleAuthorizer`).
2. `SECRETARY` e `VIEWER` deixam de alcançar o agente, as propostas, a base de
   conhecimento e o contexto de IA das fichas, que antes vinham de `record:view`
   e `patient-form:view`. Os pacotes de IA são licenciados por profissional.
3. `clinic-module:view` e `clinic-module:assign` (ver e liberar pacotes para os
   membros) ficam com `OWNER` e `ADMIN`.
4. `clinic-license:manage` (contratar pacotes e limites de profissionais) é
   reservada a `SUPER_ADMIN` e fica fora de todos os papéis da clínica,
   inclusive `OWNER` e `ADMIN`, que passam a receber `Permission.clinicScoped()`
   em vez de `Permission.all()`.

## Suporte global (multiclínica)

`support-access:enter` (entrar em qualquer clínica pelo suporte) e
`support-user:manage` (criar e revogar usuários de suporte) também são globais e
ficam fora de todos os papéis da clínica. O papel global `SUPPORT` entra em
qualquer clínica sem ser funcionário dela, por um vínculo técnico
(`ClinicMember.supportAccess`) sem papel de clínica, fora da equipe e da licença.
Lá dentro ele só tem as permissões de leitura de `SUPPORT_PERMISSIONS`
(`GlobalAuthorizer`), sem dados clínicos (prontuário, perfil clínico, documentos,
formulários, alertas e IA), e o `AuthGuard` recusa qualquer método que não seja
de leitura. `SUPER_ADMIN` entra do mesmo jeito, com acesso total. Cada entrada e
saída fica no log de auditoria da clínica (`SUPPORT_ACCESS:ENTER` e
`SUPPORT_ACCESS:LEAVE`), assim como cada request feita lá dentro.

## Perfil clínico e alertas (L1-07)

Na ficha do paciente, membros com as permissões clínicas do papel e acesso
`FULL` podem preencher alergias, condições crônicas e medicações, além de criar,
editar, ativar e desativar alertas. O perfil mantém o profissional escolhido
na criação. Uma atualização pode limpar um campo explicitamente com `null`.

O acesso `READ_ONLY` permite consultar dados clínicos conforme o papel.
`REGISTER_ONLY` permite as rotinas cadastrais e de agenda concedidas ao membro.
`OWNER` e `ADMIN` têm acesso clínico aos pacientes da própria clínica.

Alertas ativos de gravidade `HIGH` aparecem como **Alertas críticos** na nova
evolução e nos detalhes de um atendimento em aberto. Na Recepção, membros com
acesso clínico veem os dados ao revisar o paciente antes de confirmar a chamada.
Alertas desativados continuam disponíveis na ficha para consulta e reativação.

## Revisão v0.7.0 (existência das evoluções e histórico de atendimentos)

Regra pedida pelo solicitante em 2026-12-11: quem tem acesso ao prontuário do paciente vê que cada
evolução existe (data, autor, tipo), mas só o autor lê o conteúdo.

1. `GET /records` sem `term` e sem `clinicalStatus` lista todas as evoluções dos pacientes que o
   membro pode ler (`ClinicPatientAccess` com leitura, ou OWNER/ADMIN), de qualquer autor. As que ele
   não pode ler vêm com `redacted: true`: sem texto, anexos, etiquetas e situação clínica, com título
   "Evolução em dd/mm (conteúdo restrito ao autor)" (`STANDARD`) ou o placeholder de sigilo do perfil
   (`AUTHOR_ONLY`, ex.: "Sessão de psicologia em dd/mm (conteúdo sigiloso)").
2. A leitura do conteúdo não mudou: autor; SUPER_ADMIN só nos `STANDARD`; concessão do autor só nos
   `AUTHOR_ONLY`. `GET /records/:id` de outro autor segue 403.
3. Busca por termo e filtro de situação clínica olham o conteúdo, então continuam restritos ao que o
   membro pode ler (senão o filtro vazaria o texto).
4. Suporte global e quem só tem `REGISTER_ONLY` não veem evoluções. Concessão negada pelo gestor
   (`DocumentPermission.canView = false`) continua escondendo o registro.
5. O DTO da evolução traz `authorName`, `responsibleProfessionalName` e `responsibleProfessionKind`.
6. `GET /patients/:patientId/care-history` (`appointment:view` e acesso `appointment` ao paciente):
   consultas do paciente com data, profissional, procedimento, situação, posição na série e, para
   quem lê o prontuário, quantas evoluções cada consulta tem. Agrupa por profissional. Não devolve a
   observação da consulta nem o motivo do cancelamento.
