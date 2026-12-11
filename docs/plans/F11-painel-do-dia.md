# F11 — Painel do dia com ações

**Status:** ✅ Concluída ([#47](https://github.com/Andre-Eduardo/agenda/pull/47)) · **Esforço:** médio · **Depende de:** F05 e F10 (blocos ligados a eles entram quando estiverem prontos) · **Referências:** Pulse ("Raio-X do dia", `GET /overview` em `server/routes-admin.mjs`), ZenFisio (painel com evoluções pendentes), SensPsi ("Acontecendo agora")

## Objetivo
Trocar o dashboard informativo por um painel do que fazer agora, por papel.

## Estado atual no agenda
- `apps/web/src/views/modules/dashboard/pages/index/index.tsx` monta o painel no cliente com
  `useSearchOperationalAppointments`, `useSearchRecords` e outras queries.

## O que fazer

### Server
- `GET /dashboard/today` (novo, agregado por papel e escopo), retornando blocos:
  - **Agenda de hoje:** total, chegaram, em atendimento, finalizados, faltas.
  - **Dinheiro:** previsto hoje, recebido hoje, pendente de consultas finalizadas (do relatório de
    receita) e **em risco**: consultas dos próximos 7 dias ainda não confirmadas, com valor.
  - **Evoluções pendentes:** atendimentos `COMPLETED` sem registro assinado do profissional
    (só o próprio profissional; OWNER/ADMIN veem o total).
  - **Pendências da recepção:** contagem de tarefas abertas (F05).
  - **Recuperação:** contagem por fila (F10).
  - **Acontecendo agora:** últimas chegadas, pagamentos recebidos, formulários concluídos.
- Cada bloco respeita a permissão (`financial-report:view` para dinheiro, etc.) e o escopo de
  agendas. Blocos sem permissão não vêm na resposta.

### Web
- Reorganizar o dashboard em cards de ação com link direto (abrir fila, abrir evolução pendente,
  abrir recuperação). Profissional vê primeiro a fila e as evoluções pendentes; recepção vê
  chegadas, pendências e confirmações; gestor vê dinheiro e indicadores.

### Testes
- BDD do endpoint por papel (secretária sem bloco financeiro, profissional só com a própria agenda).
- Playwright: cada card navega para a tela certa.

## Critérios de aceite
- Uma única chamada monta o painel; nenhum bloco mostra dado fora do escopo do usuário.

## Como ficou

### Server
- `GET /dashboard/today` (`appointment:view`, `Cache-Control: no-store`) monta todos os blocos em uma
  chamada (`TodayDashboardService` + `DashboardRepository`). O dia é o dia local da clínica
  (`toZonedParts`/`fromZonedParts`), e o escopo de agendas é o mesmo da fila de atendimento
  (`AttendanceScope.operableAgendas`): OWNER/ADMIN veem todas, os demais só as agendas que operam.
- Blocos e permissões (bloco sem permissão vem `null`):
  - `agenda` (`appointment:view`): total, aguardando (chegou/chamado), em atendimento, finalizados,
    faltas (não compareceu/não aguardou) e a chegar.
  - `money` (`financial-report:view`): previsto, recebido e pendente das consultas de hoje, pela
    mesma projeção do relatório de receita (`projectAppointmentRevenue`), mais as consultas não
    confirmadas de agora até o fim do 7º dia, com o valor do procedimento.
  - `pendingEvolutions` (`record:create`): atendimentos finalizados nos últimos 30 dias sem registro
    assinado ligado à consulta. O profissional vê só as próprias; OWNER/ADMIN, o total. Até 5 itens,
    os mais antigos primeiro.
  - `receptionTasks` (`reception-task:view`): pendências abertas da recepção (F05).
  - `activity` (`appointment:view`): últimas chegadas do dia; os pagamentos recebidos só vêm com
    `appointment-payment:view`.

### Web
- `TodayActionCards` substitui os contadores do topo do dashboard. Cada card tem link direto:
  agenda → fila da recepção (ou agenda do dia, sem o módulo de recepção), evoluções pendentes → nova
  evolução da consulta mais antiga (e cada item da lista), pendências → recepção, confirmações →
  agenda dos próximos 7 dias, dinheiro → relatório do dia, acontecendo agora (chegadas e pagamentos
  recentes) → fila do dia. A ordem segue o papel: gestor começa por
  dinheiro e confirmações, profissional pelas evoluções, recepção pela agenda e pendências.

### Testes
- BDD `test/features/dashboard/today.feature`: dono vê tudo; secretária sem dinheiro nem evoluções;
  profissional só com a própria agenda.
- Unit `today-dashboard.service.test.ts` e `TodayActionCards/utils.test.ts`.
- Playwright `tests/dashboard/today-action-cards.test.ts`: cada card navega para a tela certa e a
  secretária não vê os blocos de dinheiro e evoluções.

## Desvios e pendências
- **Recuperação (F10)** entrou no painel no PR da F10 (#48): bloco `recovery` com a contagem por fila
  (`recovery:view`) e card "Recuperação".
- **Formulários concluídos** não aparecem em "acontecendo agora" (não há formulário de paciente
  ainda); o card mostra só chegadas e pagamentos.
- **Confirmações** ficam dentro do bloco de dinheiro (exigem `financial-report:view`), porque mostram
  valor em risco. A recepção continua vendo as confirmações na própria tela de recepção.
- O snapshot visual `dashboard-page` (`@visual`) muda com os novos cards e precisa ser regenerado no
  ambiente que gera os snapshots oficiais.
