# Autor das evoluções e histórico de atendimentos do paciente

Pedido de 11/12/2026: na página do paciente não aparecia quem escreveu cada evolução, nem quais
consultas o paciente já fez e com quem. Numa clínica multiprofissional o mesmo paciente pode ter
vários tratamentos ao mesmo tempo (psicologia, fisioterapia, nutrição).

## Regra de leitura das evoluções

Quem tem acesso ao prontuário vê que cada evolução existe (data, autor, profissão, tipo). Só o autor lê
o conteúdo. Essa regra combina com o que já existia:

| Quem | Antes | Agora |
| --- | --- | --- |
| Autor | Lê as suas | Igual |
| Outro profissional com acesso ao paciente | Não via as evoluções dos colegas | Vê data, autor e tipo; conteúdo fechado |
| OWNER/ADMIN sem papel de profissional | Não via nenhuma evolução | Vê data, autor e tipo; conteúdo fechado |
| SUPER_ADMIN (o `admin` do seed) | Lia todas as comuns; sigilosas só como placeholder | Igual |
| Psicologia (`AUTHOR_ONLY`) | Só o autor ou quem ele liberou | Igual; para os demais aparece "Sessão de psicologia em dd/mm (conteúdo sigiloso)" |

O usuário `admin` do seed é SUPER_ADMIN, por isso via o conteúdo de tudo nos testes locais.

Busca por termo e filtro de situação clínica seguem só no que o membro pode ler. Regras completas em
`docs/rbac-matrix.md` (v0.7.0).

## Histórico de atendimentos

`GET /patients/:patientId/care-history` e a seção "Histórico de atendimentos" na página do paciente:

- um cartão por profissional (cada acompanhamento): profissão, especialidade, atendimentos feitos,
  último, próximo e faltas. Clicar no cartão filtra a lista;
- a lista de consultas: data, profissional, tipo ou procedimento, "Sessão 3 de 8" quando a consulta é de
  uma série (F18), situação e, para quem lê o prontuário, quantas evoluções a consulta tem;
- os blocos "Próxima consulta" e "Última consulta" do topo passaram a vir daí.

O histórico não traz a observação da consulta nem o motivo do cancelamento, que podem ter texto
clínico.

## Referências usadas

- **OpenEMR** (`interface/patient_file/history/encounters.php`): a lista "Past Encounters" mostra data,
  motivo e profissional de todo atendimento; quando o usuário não tem a ACL da sensibilidade do
  atendimento, o motivo e os formulários aparecem como "(No access)", mas a linha continua. É a mesma
  regra adotada aqui. Também agrupa atendimentos por "Issue" (problema/tratamento) e permite filtrar
  por ele.
- **Ottehr** (`PastVisitsTable`, `patient-visit-history`): histórico de visitas por paciente com data,
  tipo, motivo, profissional, local e situação; retornos ficam aninhados na visita de origem; filtros por
  tipo, situação e período.
- **Pulse** (MIT, `PatientDrawer360`, `FolhaDeRosto`): cada evolução mostra "data · nome do
  profissional"; "Últimos atendimentos" na folha de rosto. Tem escopo opcional "só meus pacientes" com
  acesso emergencial auditado (break-glass).
- **SensPsi** (só referência de produto): prontuário de psicologia lido só por quem escreveu, já
  aplicado no F22.

## Próximo passo possível

Agrupar por profissional cobre o caso comum (um tratamento por profissional). Se a clínica precisar de
mais de um tratamento com o mesmo profissional, ou de um tratamento com vários profissionais, o passo
seguinte é uma entidade "Tratamento" (como o Issue do OpenEMR ou o EpisodeOfCare do FHIR), à qual
consultas, séries e evoluções se ligam, com início, fim e motivo.
