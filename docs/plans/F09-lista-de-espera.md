# F09 — Lista de espera com aviso no cancelamento

**Status:** ⏳ Pendente · **Esforço:** médio · **Depende de:** F02 (para analisar depois) · **Referência:** SensPsi (README, "Lista de espera") — só referência de produto, sem copiar código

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
