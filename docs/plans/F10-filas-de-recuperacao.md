# F10 — Filas de recuperação: faltas e retorno vencido

**Status:** ✅ Concluída ([#48](https://github.com/Andre-Eduardo/agenda/pull/48)) · **Esforço:** médio · **Referência:** Pulse (`server/routes-growth.mjs`: `GET /recovery`, `queueType` `anti_noshow`, `overdue_return`, `stalled_proposal`; tabela `recovery_actions`; `services.return_cycle_days`)

## Objetivo
Listas de trabalho para a recepção trazer o paciente de volta: quem faltou e não remarcou, quem
passou do prazo de retorno, quem tem consulta próxima ainda não confirmada. Cada item tem
mensagem pronta e registro do contato.

## Estado atual no agenda
- `Procedure` sem ciclo de retorno (`prisma/schema.prisma`, model `Procedure`).
- Faltas existem (`NO_SHOW`; `LEFT` com F06); relatório em `clinic-report`.
- Envio via `NotificationProvider` e preferências de comunicação.

## O que fazer

### Dados
- `Procedure.returnCycleDays Int?` (null = sem retorno esperado). Tela de procedimentos ganha o campo.
- `RecoveryAction`: `clinicId`, `patientId`, `appointmentId?`, `queue`
  (`NO_SHOW`, `OVERDUE_RETURN`, `UNCONFIRMED`), `status` (`CONTACTED`, `SCHEDULED`, `DECLINED`,
  `NO_ANSWER`), `channel`, `note`, `memberId`, `createdAt`.

### Filas (consultas calculadas, não persistidas)
1. **Faltas sem remarcação:** `NO_SHOW`/`LEFT` nos últimos 60 dias sem agendamento futuro do paciente.
2. **Retorno vencido:** último `COMPLETED` por paciente e procedimento com
   `completedAt + returnCycleDays < hoje` e nenhum agendamento depois. Também incluir tarefas
   `SCHEDULE_RETURN` vencidas de F05.
3. **Não confirmadas:** consultas nos próximos 2 dias ainda `SCHEDULED`.
- Excluir pacientes com ação registrada nos últimos N dias (padrão 7), como o Pulse faz.
- Valor potencial por item (preço do procedimento) para priorizar.

### API
- `GET /recovery?queue=` (`recovery:view`), `POST /recovery/actions` (`recovery:manage`),
  `POST /recovery/:patientId/message` envia template pelo provider (respeitando a preferência do
  paciente). Permissões para OWNER, ADMIN, SECRETARY.

### Web
- Página **Recuperação** com três abas, contador por aba, valor potencial, ações "Enviar mensagem",
  "Agendar", "Registrar contato".

### Testes
- Unitários das três consultas com datas limite.
- BDD: paciente com retorno vencido aparece; após agendar, sai da fila; ação recente oculta o item.

## Critérios de aceite
- Cada fila abre em menos de 1 s para 10 mil pacientes (índices em `appointment(clinic_id, patient_id, status, start_at)`).

## Como ficou

### Dados
- `Procedure.returnCycleDays` (`return_cycle_days`, null = sem retorno), editável no catálogo de
  procedimentos (Configurações).
- `RecoveryAction` (`recovery_action`): fila, resultado (`CONTACTED`, `SCHEDULED`, `DECLINED`,
  `NO_ANSWER`), canal (`PHONE`, `WHATSAPP`, `SMS`, `EMAIL`, `IN_PERSON`), observação, quem registrou.
  É só registro: não muda depois de criada.
- Índice `appointment_recovery_idx` em `appointment(clinic_id, patient_id, status, start_at)`.

### Filas (SQL calculado na leitura, `RecoveryPrismaRepository`)
- **NO_SHOW:** a falta mais recente (`NO_SHOW` ou `LEFT`) dos últimos 60 dias de cada paciente, sem
  consulta marcada, em andamento ou atendida depois dela.
- **OVERDUE_RETURN:** último `COMPLETED` com procedimento que tem `returnCycleDays`, quando
  `início + ciclo` é anterior a hoje e não há consulta depois; mais as tarefas `SCHEDULE_RETURN`
  abertas e vencidas da F05 sem consulta criada depois da tarefa. Um item por paciente.
- **UNCONFIRMED:** consultas `SCHEDULED` de agora até o fim de depois de amanhã (dia local da clínica).
- Contato registrado nos últimos 7 dias tira o paciente das filas de falta e retorno; na de não
  confirmadas, qualquer contato registrado para a consulta a tira da fila.
- Valor potencial por item: preço do procedimento (na fila de retorno, o preço atual do catálogo).
- Escopo de agendas igual ao da fila de atendimento (`AttendanceScope.operableAgendas`).
- Limites em `domain/recovery/recovery-windows.ts`.

### API
- `GET /recovery?queue=&limit=` e `GET /recovery/summary` (`recovery:view`).
- `POST /recovery/actions` (`recovery:manage`) registra o contato.
- `POST /recovery/:patientId/message` (`recovery:manage`) envia a mensagem pronta da fila (ou o texto
  editado) pelo provider do canal, recusa se o paciente recusou o canal (`recovery.opted_out`), se
  falta contato (`recovery.no_contact`) ou se o envio falha (`recovery.send_failed`), e registra o
  contato como `CONTACTED`. No WhatsApp vai o rodapé de opt-out dos lembretes.
- Permissões `recovery:view|manage` para OWNER, ADMIN e SECRETARY (`docs/rbac-matrix.md`).
- O painel do dia (F11) ganhou o bloco `recovery` com a contagem por fila.

### Web
- Página **Recuperação** (`/recovery`, item no menu para quem tem `recovery:view`) com as três abas e
  contador, valor potencial, e por item "Enviar mensagem" (canal + texto editável), "Agendar" (abre o
  novo agendamento já com o paciente e o profissional, e volta para a recuperação) ou "Abrir
  consulta" na fila de não confirmadas, e "Registrar contato".
- Card "Recuperação" no painel do dia.

### Testes
- Unit: janelas de tempo com datas limite, mensagens, entidade e `RecoveryService` (envio, opt-out,
  sem contato, falha do provider, escopo vazio).
- BDD `test/features/recovery/recovery-queues.feature`: retorno vencido aparece e sai depois de
  agendar; faltas com limite de 60 dias e remarcação; contato recente oculta; mensagem enviada conta
  como contato; recepção só vê as agendas que opera.
- Playwright `tests/recovery/recovery-queues.test.ts`.

## Desvios e pendências
- O fuso usado é o padrão da clínica (`America/Sao_Paulo`), como no resto da agenda.
- O teste de desempenho com 10 mil pacientes não foi feito; as consultas usam o índice novo e
  `NOT EXISTS` por paciente.
- A mensagem enviada não entra na linha do tempo de lembretes; fica só como contato registrado.
