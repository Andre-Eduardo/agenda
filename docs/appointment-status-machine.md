# Máquina de estados do agendamento

O estado inicial de um agendamento é `SCHEDULED`. Cada alteração de estado passa pelo agregado `Appointment`, que rejeita transições fora da matriz abaixo com HTTP 409. Os estados `COMPLETED`, `CANCELLED`, `NO_SHOW` e `LEFT` são finais.

| Estado atual | Próximos estados permitidos |
| --- | --- |
| `SCHEDULED` | `CONFIRMED`, `ARRIVED`, `CANCELLED`, `NO_SHOW` |
| `CONFIRMED` | `ARRIVED`, `CANCELLED`, `NO_SHOW` |
| `ARRIVED` | `CALLED`, `IN_PROGRESS`, `CANCELLED`, `LEFT` |
| `CALLED` | `IN_PROGRESS`, `ARRIVED`, `CANCELLED`, `LEFT` |
| `IN_PROGRESS` | `COMPLETED` |
| `COMPLETED`, `CANCELLED`, `NO_SHOW`, `LEFT` | Nenhum |

`ARRIVED` pode seguir diretamente de `SCHEDULED` quando o paciente comparece sem confirmação prévia. `NO_SHOW` só é possível antes do check-in. O cancelamento exige uma justificativa não vazia; espaços nas extremidades são removidos antes de salvar. A edição dos dados do agendamento não é permitida após um estado final.

## Chamado, em atendimento e não aguardou (F06)

- `CALLED` significa que o paciente foi chamado para a sala, mas o atendimento ainda não começou. `POST /attendance/{id}/calls` leva `ARRIVED → CALLED` e grava `calledAt` na primeira chamada. Chamar de novo um paciente `CALLED` repete o anúncio no painel e não cria transição.
- `POST /attendance/{id}/start` leva `ARRIVED | CALLED → IN_PROGRESS` e grava `startedAt`. Se o paciente não tinha sido chamado, `calledAt` recebe o mesmo horário.
- `POST /attendance/{id}/requeue` leva `CALLED → ARRIVED` (o paciente volta para a fila) e reabre a entrada do painel.
- `POST /attendance/{id}/left` leva `ARRIVED | CALLED → LEFT` ("não aguardou"), com motivo opcional (`leftReason`) e `leftAt`. `NO_SHOW` continua significando "não chegou"; o relatório mostra os dois separados e a taxa de comparecimento conta `LEFT` como ausência.
- Os endpoints legados `PATCH /appointments/{id}/call` e `/start` levam direto a `IN_PROGRESS`, como antes, para não quebrar quem usa a agenda sem fila.
- Tempo de espera = `calledAt − arrivedAt` (pelo histórico `ARRIVED → CALLED`); tempo até a sala = `startedAt − calledAt`.

## Histórico e leitura

Cada transição persiste, na mesma transação do estado atual, o estado anterior e o novo estado, o usuário e o membro da clínica que agiram, a data/hora e uma justificativa quando há cancelamento. A atualização usa comparação com o estado anterior: uma segunda ação concorrente com estado desatualizado recebe HTTP 409 e não grava histórico. A confirmação de proposta de cancelamento pelo agente segue a mesma regra.

`GET /api/v1/appointments/{id}/status-transitions` retorna o histórico em ordem cronológica. Requer a permissão de visualização de agendamentos, a clínica do agendamento e acesso ao paciente. Exemplo de item:

```json
{
  "id": "uuid-da-transicao",
  "appointmentId": "uuid-do-agendamento",
  "actorUserId": "uuid-do-usuario",
  "actorMemberId": "uuid-do-membro",
  "fromStatus": "SCHEDULED",
  "toStatus": "CANCELLED",
  "reason": "Solicitação do paciente",
  "occurredAt": "2027-03-01T09:00:00.000Z"
}
```

O histórico começa nas transições feitas após a migração `20261124160000_appointment_status_transition`. Estados anteriores não são reconstruídos, pois não há dados confiáveis de ator e horário para cada mudança antiga. A criação do agendamento permanece identificada pelos campos `createdAt` e `createdByMemberId` do próprio agendamento.
