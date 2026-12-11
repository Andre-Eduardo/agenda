# F06 — Estado Chamado separado de Em atendimento, e "não aguardou"

**Status:** ⏳ Pendente · **Esforço:** baixo · **Referência:** Pulse (`server/fila.mjs`, rotas `/fila/:id/chamar`, `/iniciar`, `/nao-aguardou`)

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
