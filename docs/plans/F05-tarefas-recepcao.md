# F05 — Tarefas da recepção geradas pelo desfecho

**Status:** ⏳ Pendente · **Esforço:** baixo · **Depende de:** F06 (recomendado) · **Referência:** Pulse (`server/fila.mjs`: `POST /fila/:id/finalizar`, tabela `recepcao_tarefas`, `GET /tarefas`)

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
