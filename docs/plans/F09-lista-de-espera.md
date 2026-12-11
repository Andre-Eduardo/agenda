# F09 — Lista de espera com aviso no cancelamento

**Status:** ✅ Concluída (11/12/2026, [#49](https://github.com/Andre-Eduardo/agenda/pull/49)) · **Esforço:** médio · **Depende de:** F02 (para analisar depois) · **Referência:** SensPsi (README, "Lista de espera") — só referência de produto, sem copiar código

## Objetivo
Quando uma consulta é cancelada com antecedência, oferecer o horário a quem está na lista de espera
daquele profissional. No SensPsi, todos da lista recebem o horário pelo WhatsApp (no máximo 3 avisos
por dia por paciente) e quem marca primeiro pelo link fica com ele.

## Decisão de escopo
O link do paciente (F02) ficou para depois. Esta versão é **mediada pela recepção**: o sistema
encontra os candidatos e envia a oferta; a recepção confirma quem aceitou. Quando F02 entrar, o
aceite passa a ser feito pelo próprio paciente (ver "Evolução").

## Estado atual no agenda
- Cancelamento: `CancelAppointmentService` e `AppointmentChangedEvent`.
- Envio de mensagens: `NotificationProvider` (Evolution/SES) em `infrastructure/notification`,
  já usado pelos lembretes, com preferência de comunicação do paciente
  (`patient-communication-preference`).

## O que fazer

### Domínio (`domain/waitlist`)
- `WaitlistEntry`: `clinicId`, `patientId`, `professionalMemberId?` (null = qualquer),
  `procedureId?`, preferências (`weekdays[]`, `periods[]` manhã/tarde/noite, `earliestDate?`),
  `note`, `status` (`ACTIVE`, `OFFERED`, `BOOKED`, `REMOVED`), `createdAt`.
- `WaitlistOffer`: `entryId`, `slotStart`, `slotEnd`, `memberId`, `sentAt`, `channel`,
  `providerMessageId`, `outcome` (`PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`).

### Aplicação
1. CRUD da lista: `POST/GET/PATCH/DELETE /waitlist` (`waitlist:view|manage`, SECRETARY, ADMIN,
   OWNER; profissional vê a própria).
2. Listener de cancelamento: se faltam mais de N horas (config da clínica, padrão 2h) e o slot
   continua livre, calcula candidatos compatíveis (profissional, procedimento, dia e período) e
   cria uma **sugestão** visível na recepção.
3. `POST /waitlist/offers` envia a oferta para os candidatos escolhidos (ou todos, se a clínica
   ligar o envio automático). Limite de 3 avisos por paciente por dia. Mensagem com template
   editável, no mesmo esquema de textos dos lembretes.
4. `POST /waitlist/offers/:id/accept` (recepção): cria o agendamento pelo fluxo normal de criação
   (com lock e checagem de conflito), marca a entrada como `BOOKED` e expira as outras ofertas do
   mesmo slot.
5. Prisma: `waitlist_entry`, `waitlist_offer`; índice por `(clinic_id, status, professional_member_id)`.

### Web
- Botão **Lista de espera** na agenda e na ficha do paciente (adicionar com preferências).
- Recepção: card "Horário liberado" com candidatos, botão **Oferecer** e, para quem respondeu,
  **Agendar**.

### Testes
- Unitários do casamento de preferências com o slot.
- BDD: cancelar gera sugestão; oferta respeita limite diário; aceitar agenda e expira as demais;
  slot ocupado no meio do caminho → aceite falha com conflito.

## Evolução com F01 e F02
- Com F01, a resposta "1" à oferta aceita automaticamente.
- Com F02, a oferta leva um link e o primeiro que confirmar fica com o horário (fluxo do SensPsi).

## Critérios de aceite
- Cancelamento com antecedência mostra candidatos em segundos.
- Nenhum paciente recebe mais de 3 ofertas por dia.

## Como ficou

### Servidor
- Prisma: `waitlist_entry` (profissional opcional, procedimento, dias da semana, períodos, data
  mínima, observação, status `ACTIVE | OFFERED | BOOKED | REMOVED`) e `waitlist_offer` (horário,
  canal, desfecho `PENDING | ACCEPTED | DECLINED | EXPIRED`, consulta criada). Migration
  `20261211120000_waitlist`.
- Domínio em `domain/waitlist/`: entidades, `waitlist-matching.ts` (casamento de profissional,
  procedimento, dia, período e data mínima no fuso da clínica; `MAX_OFFERS_PER_DAY = 3`,
  `MIN_LEAD_HOURS = 2`) e o texto da oferta.
- API (`waitlist:view` para ver, `waitlist:manage` para alterar; SECRETARY tem as duas, PROFESSIONAL
  só vê, OWNER e ADMIN têm tudo):
  - `GET /waitlist?status=waiting|all&patientId=`, `POST /waitlist`, `PATCH /waitlist/:id`,
    `DELETE /waitlist/:id` (remove sem apagar).
  - `GET /waitlist/openings`: horários liberados por cancelamento de 2 horas a 30 dias à frente,
    ainda livres e sem oferta aceita, cada um com os candidatos compatíveis, quantas ofertas cada
    um já recebeu no dia e a última oferta daquele horário.
  - `POST /waitlist/offers`: envia a oferta pelo canal escolhido e devolve, por entrada, a oferta
    criada ou o motivo de ter pulado (fora da preferência, já ofertado, limite diário, opt-out,
    sem contato, falha no envio).
  - `POST /waitlist/offers/:id/accept`: cria a consulta pelo fluxo normal de criação, marca a
    entrada como `BOOKED`, expira as demais ofertas do horário e devolve à espera quem ficou sem
    oferta pendente. Se o horário foi ocupado no meio do caminho, responde
    `waitlist.slot_unavailable`.
  - `POST /waitlist/offers/:id/decline`.
- Escopo de agendas igual ao da fila de atendimento (`AttendanceScope.operableAgendas`).

### Web
- Ficha do paciente: botão **Lista de espera** (com `waitlist:manage`) abre o formulário com
  profissional, dias, períodos, data mínima e observação.
- Recepção: painel **Lista de espera** com os horários liberados, os candidatos, **Oferecer** (canal
  escolhido no topo do painel), **Agendar** e **Recusou** para ofertas pendentes, e a lista de quem
  aguarda com **Remover**.

### Testes
- Unit: casamento de preferências e o aceite da oferta.
- BDD `test/features/waitlist/waitlist.feature`: cancelamento mostra os candidatos; limite de 3
  ofertas por dia; aceitar agenda e expira as demais; horário ocupado no meio do caminho não pode
  ser aceito.
- Playwright `tests/waitlist/waitlist.test.ts`.

## Desvios e pendências
- Não há listener de cancelamento: os horários liberados são calculados na leitura (consulta
  cancelada, horário ainda livre). O efeito para a recepção é o mesmo e não há sugestão para limpar
  quando o horário é ocupado de outro jeito.
- A antecedência mínima de 2 horas é uma constante, não configuração da clínica. Também não há
  envio automático para todos os candidatos.
- A mensagem da oferta usa o texto padrão ou o texto enviado na chamada; não há template editável
  nas configurações.
- O botão na agenda ficou para depois; a entrada é criada pela ficha do paciente.
