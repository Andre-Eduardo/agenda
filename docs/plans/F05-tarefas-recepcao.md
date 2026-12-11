# F05 — Tarefas da recepção geradas pelo desfecho

**Status:** ✅ Concluída (11/12/2026, [#44](https://github.com/Andre-Eduardo/agenda/pull/44)) · **Esforço:** baixo · **Depende de:** F06 (recomendado) · **Referência:** Pulse (`server/fila.mjs`: `POST /fila/:id/finalizar`, tabela `recepcao_tarefas`, `GET /tarefas`)

## Objetivo

Quando o profissional finaliza o atendimento, a recepção precisa saber o que fazer com o paciente:
agendar retorno, cobrar saldo, providenciar encaminhamento. No Pulse o desfecho gera tarefas numa
caixa da recepção, que somem quando a ação é feita (ex.: o pagamento fecha a tarefa "cobrar").

## Estado atual no agenda

- `AttendanceService.finish` só muda o status para `COMPLETED`.
- Retorno é marcado a partir do prontuário (`AppointmentFollowUpService`, `followUpFromRecordId`).
- Pendência financeira aparece em `revenue` do agendamento (`docs/appointment-revenue.md`).

## O que fazer

### Domínio (`domain/reception-task`)
- Agregado `ReceptionTask`: `clinicId`, `patientId`, `appointmentId?`, `kind`
  (`SCHEDULE_RETURN`, `COLLECT_PAYMENT`, `REFERRAL`, `MESSAGE`), `title`, `detail`, `dueDate`,
  `amountCents?`, `createdByMemberId`, `doneAt`, `doneByMemberId`, `cancelledAt`.
- Regras: uma tarefa aberta por `(appointmentId, kind)`; concluir é idempotente.

### Aplicação
1. `FinishAttendanceDto` ganha `outcome` opcional:
   `{type: 'RELEASE' | 'RETURN' | 'REFERRAL', returnInDays?, referralTo?, message?}`.
   Guardar o desfecho no agendamento (`outcomeJson`) para histórico.
2. Ao finalizar:
   - `RETURN` → tarefa `SCHEDULE_RETURN` com `dueDate = hoje + returnInDays`.
   - `REFERRAL` → tarefa `REFERRAL`.
   - Se `revenue.pending > 0` e a cobertura não é pacote, assinatura ou convênio → tarefa
     `COLLECT_PAYMENT` com o valor pendente.
   - `message` sem outra tarefa → tarefa `MESSAGE`.
3. Fechamento automático por eventos:
   - Pagamento quitado (`financial_entry` quitado) → conclui `COLLECT_PAYMENT`.
   - Novo agendamento criado com `followUpFromRecordId` ou para o mesmo paciente e profissional
     após o desfecho → conclui `SCHEDULE_RETURN`.
4. Endpoints: `GET /reception-tasks?status=open&dueUntil=`, `POST /reception-tasks/:id/done`,
   `POST /reception-tasks/:id/cancel`. Permissões novas `reception-task:view|update` para
   `OWNER`, `ADMIN`, `SECRETARY` (atualizar `docs/rbac-matrix.md`). Escopo por agenda igual ao
   `AttendanceScope`.
5. Prisma: tabela `reception_task` com índice `(clinic_id, done_at, due_date)`.

### Web
- Modal de finalizar no dashboard e na fila: escolher Liberar, Retorno em X dias (atalhos 7, 15,
  30, 90) ou Encaminhar, com recado opcional.
- Recepção (`/reception`): painel **Pendências** com as tarefas abertas e ação direta
  (abrir agendamento com paciente e profissional preenchidos; abrir registro de pagamento).

### Testes
- Unitários do agregado e do gerador de tarefas por desfecho.
- BDD: finalizar com retorno gera tarefa; criar o retorno fecha a tarefa; pagar fecha a cobrança;
  usuário fora do escopo não vê a tarefa.

## Critérios de aceite
- Nenhum desfecho com pendência some sem uma tarefa na recepção.
- Tarefas fecham sozinhas quando a ação acontece pelo fluxo normal.

## Fora do escopo
Mensagem automática ao paciente sobre o retorno (fica com F10).

## Como ficou

- **Domínio** (`domain/reception-task`): agregado `ReceptionTask` com `kind`, `detail` (para onde encaminhar),
  `note` (recado), `dueDate`, `amountCents` e resolução `DONE | AUTO_DONE | CANCELLED` com `resolvedAt` e
  `resolvedByMemberId`. Concluir é idempotente; cancelar uma tarefa concluída (ou concluir uma cancelada) dá 409.
  `receptionTasksForOutcome` decide as tarefas pelo desfecho e pelo saldo (testes em `__tests__`).
- **Banco** (`20261211060000_reception_tasks`): tabelas `reception_task` e `attendance_outcome`, índice
  `(clinic_id, resolved_at, due_date)` e índice único parcial que garante uma tarefa aberta por `(appointment_id, kind)`.
- **Finalizar:** `POST /attendance/:id/finish` aceita `{outcome: {type, returnInDays, referralTo, message}}`.
  O corpo continua opcional. Retorno exige 1 a 365 dias; encaminhamento exige o destino (400 se faltar).
  A conclusão pela agenda (`PATCH /appointments/:id/complete`) também gera a cobrança pendente.
- **Cobrança:** usa a mesma projeção de receita da agenda (`projectAppointmentRevenue`). Pacote, assinatura e
  convênio não geram cobrança. Consulta com preço e sem pagamento gera cobrança do valor do procedimento.
- **Fechamento automático:** ao listar as tarefas abertas, o servidor fecha como `AUTO_DONE` a cobrança já quitada
  e o retorno já agendado (novo agendamento não cancelado do mesmo paciente com o mesmo profissional, criado depois
  da tarefa). Fazer isso na leitura cobre todos os caminhos de pagamento (registro, quitação no livro-caixa, convênio)
  sem ouvir cada evento.
- **API:** `GET /reception-tasks?status=open|resolved&dueUntil=&limit=`, `POST /reception-tasks/:id/done` e
  `/cancel`. Permissões `reception-task:view|update` para OWNER, ADMIN e SECRETARY (`docs/rbac-matrix.md`).
  Escopo por agenda igual ao da fila (`AttendanceScope`).
- **Web:** o botão **Finalizar** da fila abre o desfecho (Liberar, Retorno com atalhos de 7, 15, 30 e 90 dias,
  Encaminhar) com recado opcional. A recepção ganhou o painel **Pendências**: **Agendar retorno** abre o novo
  agendamento com paciente, profissional e data preenchidos (`/appointments?returnFor=`), **Registrar pagamento**
  abre a consulta, e **Concluir** e cancelar resolvem à mão.
- **Testes:** unitários do agregado e do gerador; BDD `reception-task/reception-tasks.feature` (retorno fecha ao
  agendar, encaminhamento concluído à mão e idempotente, cobrança fecha ao pagar, recado, desfecho incompleto,
  recepção fora da agenda e profissional sem permissão); Playwright `tests/appointments/reception-tasks.test.ts`.

### Desvios do plano

- O desfecho fica na tabela `attendance_outcome` (colunas tipadas) e não num JSON no agendamento, para não precisar
  de cast de JSON (`docs/type-safety-patterns.md`).
- `title` não é gravado: a tela monta o texto pelo `kind`, nos três idiomas.
- O fechamento automático acontece ao listar as pendências, não por evento (ver acima).

### Pendências

- O prazo do retorno é calculado em UTC. Perto da meia-noite pode cair um dia antes ou depois do horário local.
- O retorno agendado só fecha a tarefa quando é com o mesmo profissional. Retorno com outro profissional precisa
  ser concluído à mão.
