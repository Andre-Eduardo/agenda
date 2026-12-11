# F19 — Atendimento simultâneo (grupo, pilates)

**Status:** ✅ Concluída em 11/12/2026 · **Esforço:** médio · **Referência:** ZenFisio (ROADMAP C5: "capacidade simultânea, atendimentos sobrepostos até N pacientes")

## Objetivo
Permitir que um profissional atenda vários pacientes no mesmo horário quando o procedimento é
coletivo (pilates, grupo terapêutico, hidroterapia), sem abrir mão da recusa de conflito no caso comum.

## Estado atual no agenda
- `CreateAppointmentService` e `UpdateAppointmentService`: conflito de profissional é recusa dura
  (`appointment.member_conflict`), após `lockMemberSchedule`; conflito de sala também
  (`appointment.room_conflict`). Ver `docs/agenda-disponibilidade-conflitos.md`.

## O que fazer
1. `Procedure.maxConcurrentPatients Int @default(1)` e, para salas, `Room.capacity Int @default(1)`.
2. Regra de conflito nova (no repositório, `findConflicts`):
   - Se todos os agendamentos sobrepostos e o novo usam **o mesmo procedimento** com
     `maxConcurrentPatients > 1` e **o mesmo início e fim**, aceitar até o limite.
   - Qualquer outra sobreposição continua recusada.
   - Sala: soma de pacientes não passa da capacidade.
   - Mesmo paciente duas vezes no mesmo horário: sempre recusado.
3. Erro novo `appointment.group_full` quando o limite é atingido.
4. Agenda web: consultas do mesmo grupo aparecem como um bloco "Pilates (3/5)" que abre a lista
   de pacientes; arrastar o bloco move o grupo inteiro (com confirmação).
5. Fila e chamada: cada paciente continua com seu próprio status.
6. Séries (F18) usam a mesma regra.

## Testes
- Unitários da regra (limite, horários diferentes, procedimentos diferentes, mesmo paciente).
- BDD: quinto paciente entra, sexto recebe `group_full`; corrida de dois pedidos para a última vaga
  (o lock garante um só).
- Playwright: bloco agrupado na agenda.

## Critérios de aceite
- Com `maxConcurrentPatients = 1` (padrão), o comportamento é idêntico ao atual.
