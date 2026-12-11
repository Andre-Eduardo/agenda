# Disponibilidade e conflitos na agenda

O calendário mostra faixas de **fora do expediente** quando existe um horário de trabalho cadastrado para o dia e faixas de **bloqueio** com o motivo registrado. Sem horário cadastrado para o dia, a grade não indica indisponibilidade e o servidor não emite o aviso de expediente. As faixas são informativas. O servidor valida novamente o intervalo ao salvar.

## Ao criar ou atualizar um atendimento

- `appointment.outside_working_hours` e `appointment.member_block` são avisos de disponibilidade. A pessoa pode confirmar a operação. A segunda tentativa envia `confirmOutsideAvailability: true`, que se aplica somente a esses avisos.
- `appointment.member_conflict` indica sobreposição na agenda do profissional. O limite padrão do procedimento é 1. Com um limite maior, a agenda aceita pacientes distintos quando todas as consultas sobrepostas têm o mesmo procedimento e os mesmos instantes de início e fim.
- `appointment.group_full` indica que a entrada ultrapassaria o limite de pacientes do grupo.
- `appointment.patient_conflict` indica que o paciente já tem uma consulta ativa sobreposta na clínica, inclusive com outro profissional.
- `appointment.room_conflict` indica que a sala atingiria sua capacidade em algum instante do intervalo. A capacidade padrão é 1. Quando o gerenciamento de salas está ativo, cada consulta ativa vinculada à sala ocupa uma vaga. Uma vaga é liberada no instante em que a consulta termina.

As verificações consideram consultas ativas e ignoram as excluídas, canceladas, concluídas e marcadas como falta. O servidor bloqueia a agenda do profissional na transação antes de conferir as vagas. Também bloqueia a agenda do paciente e da sala ao conferir seus respectivos conflitos. Assim, pedidos concorrentes para a última vaga não podem ocupá-la ao mesmo tempo.

## Atendimento em grupo no calendário

Configure o **máximo de pacientes simultâneos** no catálogo de procedimentos e a **capacidade** no cadastro de salas. A agenda exibe um bloco com o nome do procedimento e a ocupação, como **Pilates (3/5)**. Clique nele para ver a lista de pacientes e abrir cada consulta. A fila, a chamada e o status continuam individuais.

Na visão **Profissionais**, arraste o bloco para outro horário ou profissional e confirme. O servidor confere se os integrantes continuam os mesmos e valida o destino antes de mover todas as consultas em uma única transação. Se a composição do grupo mudou, a agenda é atualizada para que a equipe possa conferir os pacientes e tentar novamente. A duração e a sala de cada consulta são preservadas.

### Restrições no banco (F19)

- `appointment_member_no_time_overlap` continua recusando sobreposição do mesmo profissional, exceto
  entre agendamentos do mesmo grupo (mesmo procedimento, mesmo início e fim). O limite
  `maxConcurrentPatients` é aplicado pela aplicação, sob o lock do profissional.
- `appointment_room_no_time_overlap` foi removida: salas com `capacity > 1` aceitam sobreposição de
  profissionais diferentes, o que uma restrição por linha não expressa. A capacidade da sala é
  aplicada pela aplicação, sob o lock da sala (`lockRoomSchedule`).
