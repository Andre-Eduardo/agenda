# F18 — Série de sessões com feriados, ligada a pacote e assinatura

**Status:** ⏳ Pendente · **Esforço:** médio · **Referências:** ZenFisio (ROADMAP C4 e C7: feriados nacionais, móveis, estaduais e municipais; séries com prévia que pulam feriados e horários lotados; remarcar ou cancelar uma ou todas), SensPsi (sessão fixa semanal e mensalidade)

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
