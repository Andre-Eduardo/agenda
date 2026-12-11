# F11 — Painel do dia com ações

**Status:** ⏳ Pendente · **Esforço:** médio · **Depende de:** F05 e F10 (blocos ligados a eles entram quando estiverem prontos) · **Referências:** Pulse ("Raio-X do dia", `GET /overview` em `server/routes-admin.mjs`), ZenFisio (painel com evoluções pendentes), SensPsi ("Acontecendo agora")

## Objetivo
Trocar o dashboard informativo por um painel do que fazer agora, por papel.

## Estado atual no agenda
- `apps/web/src/views/modules/dashboard/pages/index/index.tsx` monta o painel no cliente com
  `useSearchOperationalAppointments`, `useSearchRecords` e outras queries.

## O que fazer

### Server
- `GET /dashboard/today` (novo, agregado por papel e escopo), retornando blocos:
  - **Agenda de hoje:** total, chegaram, em atendimento, finalizados, faltas.
  - **Dinheiro:** previsto hoje, recebido hoje, pendente de consultas finalizadas (do relatório de
    receita) e **em risco**: consultas dos próximos 7 dias ainda não confirmadas, com valor.
  - **Evoluções pendentes:** atendimentos `COMPLETED` sem registro assinado do profissional
    (só o próprio profissional; OWNER/ADMIN veem o total).
  - **Pendências da recepção:** contagem de tarefas abertas (F05).
  - **Recuperação:** contagem por fila (F10).
  - **Acontecendo agora:** últimas chegadas, pagamentos recebidos, formulários concluídos.
- Cada bloco respeita a permissão (`financial-report:view` para dinheiro, etc.) e o escopo de
  agendas. Blocos sem permissão não vêm na resposta.

### Web
- Reorganizar o dashboard em cards de ação com link direto (abrir fila, abrir evolução pendente,
  abrir recuperação). Profissional vê primeiro a fila e as evoluções pendentes; recepção vê
  chegadas, pendências e confirmações; gestor vê dinheiro e indicadores.

### Testes
- BDD do endpoint por papel (secretária sem bloco financeiro, profissional só com a própria agenda).
- Playwright: cada card navega para a tela certa.

## Critérios de aceite
- Uma única chamada monta o painel; nenhum bloco mostra dado fora do escopo do usuário.
