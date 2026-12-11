# F06 — Estado Chamado separado de Em atendimento, e "não aguardou"

**Status:** ✅ Concluída (11/12/2026, [#43](https://github.com/Andre-Eduardo/agenda/pull/43)) · **Esforço:** baixo · **Referência:** Pulse (`server/fila.mjs`, rotas `/fila/:id/chamar`, `/iniciar`, `/nao-aguardou`)

## Objetivo

Hoje **Chamar** leva `ARRIVED` direto a `IN_PROGRESS` (`AttendanceService.call`). Com isso, o tempo
de espera até a sala e o paciente que foi chamado e não apareceu ficam invisíveis. O Pulse separa
`called` de `in_progress` e permite registrar quem foi embora depois de chegar. O próprio
`docs/modulo-chamada-pacientes.md` já propõe essa separação.

## Estado atual no agenda

- `AppointmentStatus` em `apps/server/src/domain/appointment/entities/appointment.entity.ts`.
  Matriz: `ARRIVED → IN_PROGRESS | CANCELLED`; `NO_SHOW` só antes do check-in.
- `Appointment.call()` grava `calledAt` e muda o status para `IN_PROGRESS`.
- `AttendanceService.call/finish` em `application/attendance/services/attendance.service.ts`.
- Histórico em `appointment_status_transition` (`docs/appointment-status-machine.md`).

## O que fazer

### Domínio
1. Novo status `CALLED`. Matriz nova:
   - `ARRIVED → CALLED | IN_PROGRESS | CANCELLED | LEFT`
   - `CALLED → CALLED (rechamar, sem transição) | IN_PROGRESS | ARRIVED (voltou para a fila) | LEFT`
   - `IN_PROGRESS → COMPLETED`
2. Novo status final `LEFT` ("não aguardou"), com motivo opcional. Não confundir com `NO_SHOW`,
   que continua significando "não chegou".
3. `Appointment.call()` passa a ir para `CALLED`; novo `Appointment.start()` vai para `IN_PROGRESS`
   e grava `startedAt` (novo campo). Novo `Appointment.markLeft(reason)`.
4. Tratar `CALLED` como "ativo" em conflitos (`findConflicts`) e nos `OPEN_STATUSES` do relatório
   (`clinic-report/services/appointment-report.builder.ts`). `LEFT` conta como falta no relatório,
   em linha própria.

### Aplicação e API
- `POST /attendance/:id/calls`: `ARRIVED|CALLED → CALLED` (rechamar continua anunciando na TV).
- `POST /attendance/:id/start` (novo, `appointment:update`): `ARRIVED|CALLED → IN_PROGRESS`.
- `POST /attendance/:id/left` (novo, `appointment:checkin`): `ARRIVED|CALLED → LEFT`.
- Manter `PATCH /appointments/:id/call` e `/start` legados compatíveis (call → CALLED).
- Migration Prisma: enum + `started_at`. Backfill: nada a converter (não há `CALLED` hoje).
- Regenerar `openapi.json` e o client (`pnpm -F @agenda-app/server openapi:generate`,
  `pnpm -F @agenda-app/client codegen`).

### Web
- `attendance/components/AttendanceQueue`: coluna/selo "Chamado há X min"; botões **Iniciar**,
  **Chamar novamente**, **Não aguardou** (com confirmação e motivo).
- Dashboard do profissional: mesmo fluxo.
- Labels e traduções nos três idiomas (`STATUS_LABELS`, i18n).

### Testes
- Unitários do agregado (matriz completa e eventos).
- BDD: chegar → chamar → iniciar → finalizar; chegar → chamar → não aguardou; rechamar não cria
  transição; corrida de dois operadores iniciando (409).
- Playwright: fila da recepção com os novos botões.

## Critérios de aceite
- Chamar não inicia o atendimento; o profissional confirma o início.
- Relatório mostra "não aguardou" separado de falta.
- Tempo de espera (chegada → chamada) e de sala (chamada → início) calculáveis pelo histórico.

## Fora do escopo
Classificação de risco e ordenação da fila (F08, para depois).

## Como ficou

- **Domínio:** `AppointmentStatus` ganhou `CALLED` e `LEFT`. Matriz: `ARRIVED → CALLED | IN_PROGRESS | CANCELLED | LEFT`,
  `CALLED → IN_PROGRESS | ARRIVED | CANCELLED | LEFT`, `LEFT` é final. Novos campos `startedAt`, `leftAt`, `leftReason`.
  `call()` vai para `CALLED` e grava `calledAt` só na primeira chamada; `start()` grava `startedAt` (e `calledAt`, se o
  paciente não tinha sido chamado); `returnToQueue()` e `markLeft(reason)`.
- **Migration** `20261211050000_appointment_called_and_left`: valores do enum, colunas novas e backfill de
  `started_at = called_at` para atendimentos já iniciados ou concluídos.
- **API:** `POST /attendance/{id}/calls` (→ `CALLED`, rechamar anuncia de novo sem transição), `/start`
  (permissão `appointment:start`), `/requeue` (`appointment:call`) e `/left` (`appointment:checkin`, motivo opcional).
  `CALLED` conta como ativo em conflitos de horário, na fila, no painel da TV e no relatório (em aberto). `LEFT` sai da
  fila, do painel, dos conflitos, da receita e do repasse.
- **Relatório:** `left` ("não aguardou") em linha própria no resumo, por profissional e por dia; a taxa de
  comparecimento passa a ser `completed / (completed + noShow + left)`.
- **Web:** a fila (`AttendanceQueue`, usada na recepção e no dashboard do profissional) mostra "Chamado há X min" e os
  botões **Iniciar**, **Voltar para a fila**, **Chamar novamente** e **Não aguardou** (com motivo). Rótulos, cores e
  traduções de `CALLED`/`LEFT` nos três idiomas; relatórios mostram a coluna "Não aguardaram".
- **Testes:** unitários do agregado; BDD em `attendance/attendance-flow.feature` (chamar → iniciar → finalizar, segundo
  início 409, não aguardou, voltar para a fila, rechamar sem transição, histórico); Playwright
  `tests/appointments/attendance-queue.test.ts`.

### Desvio do plano

Os endpoints legados `PATCH /appointments/{id}/call` e `/start` continuam levando direto a `IN_PROGRESS` (agora aceitam
também `CALLED`). Mudar o legado para `CALLED` quebraria a agenda de quem não usa a fila, que não tem botão de iniciar.

### Pendências

- O destino só fica registrado na fila quando o painel da TV está publicado (comportamento anterior, não mudou).
- Os testes Playwright `reception.test.ts` "secretary records arrival and call…" e "viewer can open the patient…"
  já falham em `develop` (diálogo "Antes do atendimento" e botão "Atualizar" duplicado). Não foram tocados aqui.
