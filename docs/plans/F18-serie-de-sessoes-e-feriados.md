# F18 — Série de sessões com feriados, ligada a pacote e assinatura

**Status:** ✅ Concluída (11/12/2026, PR #46) · **Esforço:** médio · **Referências:** ZenFisio (ROADMAP C4 e C7: feriados nacionais, móveis, estaduais e municipais; séries com prévia que pulam feriados e horários lotados; remarcar ou cancelar uma ou todas), SensPsi (sessão fixa semanal e mensalidade)

## Objetivo
Marcar de uma vez um tratamento (ex.: 10 sessões, terça e quinta às 8h) ou uma sessão semanal
fixa de psicologia, com prévia de conflitos e feriados, e ligar a série ao pacote ou à assinatura
do paciente.

## Estado atual no agenda
- Criação unitária em `CreateAppointmentService` (lock do profissional, conflitos, expediente,
  bloqueio — `docs/agenda-disponibilidade-conflitos.md`).
- `PackagePlan`/`PatientPackage` (créditos) e `PatientSubscription` existem.
- Não há feriados.

## O que fazer

### Feriados (`domain/holiday`)
1. Cálculo em código dos feriados nacionais fixos e móveis (Carnaval, Sexta-feira Santa,
   Corpus Christi a partir da Páscoa).
2. `ClinicHoliday`: feriados estaduais, municipais e recessos da clínica (data, nome,
   `blocksAgenda` boolean). CRUD em Configurações → Agenda.
3. A agenda mostra feriados como faixa; criar consulta em feriado vira aviso confirmável, igual ao
   expediente (`confirmOutsideAvailability`).

### Série (`domain/appointment-series`)
1. `AppointmentSeries`: `clinicId`, `patientId`, `memberId`, `procedureId?`, regra
   (`weekdays[]`, `time`, `durationMinutes`, `count` ou `until`), `skipHolidays`,
   `patientPackageId?`, `patientSubscriptionId?`, `status`.
2. `Appointment.seriesId` + `seriesIndex` (sessão 4 de 10, usado por F20).
3. **Prévia** (`POST /appointment-series/preview`): gera as datas e marca cada uma como ok,
   feriado, fora do expediente, bloqueio ou conflito. Opção "pular e estender" para manter o total.
4. **Criar** (`POST /appointment-series`): cria todas na mesma transação, com o lock do
   profissional uma vez, e recusa se algum conflito duro sobrou.
5. Editar: remarcar ou cancelar **esta**, **esta e as próximas** ou **todas**. Cancelamento de série
   exige motivo (regra atual).
6. Pacote: série ligada a pacote não pode ter mais sessões que os créditos restantes; o crédito
   continua sendo consumido no pagamento com forma `PACKAGE`. Avisar quando o pacote acabar antes
   da série.

### Web
- No formulário de agendamento, opção **Repetir** com a regra, prévia em lista com os problemas
  destacados e escolha por linha (pular, mover).
- Ações de série no detalhe da consulta.

### Testes
- Unitários: Páscoa e móveis para 2025–2030; geração de datas; pular e estender.
- BDD: série com conflito no meio; cancelar "esta e as próximas"; série maior que o pacote.
- Playwright: criar série com prévia.

## Critérios de aceite
- Série de 20 sessões é criada em uma requisição, sem sobreposição e sem feriado não confirmado.

## Como ficou
- **Feriados** (`domain/holiday`): nacionais fixos e móveis (Carnaval segunda e terça, Sexta-feira
  Santa, Corpus Christi, a partir da Páscoa) calculados em `national-holidays.ts`, com testes de
  2025 a 2030. Tabela `clinic_holiday` (data, nome, `blocksAgenda`) para feriados estaduais,
  municipais e recessos. Endpoints `GET /holidays?from&to` (nacionais + clínica, `appointment:view`),
  `POST /holidays` e `DELETE /holidays/:id` (`clinic:update`).
- Criar ou remarcar consulta em feriado que bloqueia a agenda responde 409 `appointment.holiday`,
  confirmável com `confirmOutsideAvailability`, igual ao expediente e ao bloqueio.
- **Série** (`domain/appointment-series`): tabela `appointment_series` com a regra (dias da semana,
  hora local, duração, `count` ou `until`, `skipHolidays`, pacote e assinatura opcionais, status) e
  `appointment.series_id` + `series_index`. Datas geradas por `planSeriesDates` (limite de 60 sessões),
  com "pular e estender" para manter o total.
- `POST /appointment-series/preview` marca cada data como OK, HOLIDAY, OUTSIDE_WORKING_HOURS,
  MEMBER_BLOCK, CONFLICT (profissional ou sala), PAST ou SKIPPED, e informa os créditos livres do pacote.
- `POST /appointment-series` faz o lock do profissional uma vez, reavalia o plano e cria tudo na mesma
  transação. Recusa com 409 se sobrar conflito ou data no passado (`appointment_series.conflict`), se
  houver aviso não confirmado (`appointment_series.availability_warning`) ou se a série passar dos
  créditos livres do pacote (`appointment_series.package_insufficient_credits`). Créditos livres =
  restantes menos sessões ativas de outras séries do mesmo pacote; o crédito continua sendo consumido
  no pagamento com `PACKAGE`.
- `POST /appointment-series/:id/cancel` com escopo `ONE`, `FOLLOWING` ou `ALL` e motivo obrigatório.
  Só cancela sessões agendadas ou confirmadas; a série vira `CANCELLED` quando não sobra sessão ativa.
- **Web**: opção "Repetir" no novo agendamento (dias da semana, número de sessões, pacote, pular
  feriados), prévia com destaque e botão Pular/Incluir por data; "Sessão X de N" no detalhe; escolha
  do escopo ao cancelar uma sessão de série; seção Feriados em Configurações → Agenda; nome do feriado
  no cabeçalho do dia (dia, semana e mês) do calendário.
- Testes: unitários (Páscoa e móveis, geração de datas, entidade, conversão de fuso), BDD
  `test/features/appointment-series/` (prévia com feriado e conflito, confirmação, cancelar "esta e as
  próximas" e "todas", série maior que o pacote, CRUD de feriados), Playwright
  `tests/appointments/appointment-series.test.ts`.

## Desvios e pendências
- Remarcar em lote ("esta e as próximas" / "todas") não foi feito: cada sessão continua sendo
  remarcada pelo editar normal. Só o cancelamento tem escopo.
- Ajustes de preço, cor e modalidade do procedimento (overrides) não são aplicados à série; ela usa o
  procedimento do catálogo e a duração escolhida.
- A assinatura só é vinculada e validada (mesmo paciente e clínica); não há checagem de cota mensal na
  criação da série.
- Feriados usam o fuso padrão da clínica (`America/Sao_Paulo`), como o expediente.

