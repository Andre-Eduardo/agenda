# F10 — Filas de recuperação: faltas e retorno vencido

**Status:** ⏳ Pendente · **Esforço:** médio · **Referência:** Pulse (`server/routes-growth.mjs`: `GET /recovery`, `queueType` `anti_noshow`, `overdue_return`, `stalled_proposal`; tabela `recovery_actions`; `services.return_cycle_days`)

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
