# Roadmap de features (comparação com sistemas abertos)

Lista das features escolhidas a partir da comparação do agenda com
[Pulse](https://github.com/matheusmongarde/pulse), SensPsi, ZenFisio e Ottehr
(análise de 11/12/2026). Cada feature marcada para agora tem um plano em `docs/plans/`.

## Como usar este arquivo

1. Antes de começar uma feature, leia o plano dela (coluna **Plano**) e as dependências.
2. Ao abrir o PR da feature, troque o status para `🚧 Em andamento` e cite o PR.
3. **Ao terminar a implementação (PR mergeado), marque a caixa e troque o status para
   `✅ Concluída`, com a data e o link do PR.** Essa atualização faz parte do PR da feature.
4. Se o escopo mudar durante a implementação, atualize o plano no mesmo PR.
5. Itens em "Para analisar depois" não têm plano. Ao promovê-los, crie o plano em
   `docs/plans/` seguindo o mesmo formato e mova a linha para a primeira tabela.

Referências de código: o Pulse é MIT e pode ser reaproveitado com atribuição. SensPsi e
ZenFisio são "todos os direitos reservados": use só como referência de produto, sem copiar
código.

## Para implementar agora

Ordem sugerida: F15 → F16 → F20/F21/F22 (profissões), F06 → F05 → F07 (atendimento),
F18 → F19 (agenda), F11 → F10 → F09 (gestão), F14 e F25 (segurança) em paralelo.

| ✓ | ID | Feature | Esforço | Depende de | Status | Plano |
| --- | --- | --- | --- | --- | --- | --- |
| [x] | F05 | Tarefas da recepção geradas pelo desfecho | Baixo | F06 (recomendado) | ✅ Concluída (11/12/2026, [#44](https://github.com/Andre-Eduardo/agenda/pull/44)) | [F05](plans/F05-tarefas-recepcao.md) |
| [x] | F06 | Estado Chamado separado de Em atendimento, e "não aguardou" | Baixo | — | ✅ Concluída (11/12/2026, [#43](https://github.com/Andre-Eduardo/agenda/pull/43)) | [F06](plans/F06-chamado-e-nao-aguardou.md) |
| [x] | F07 | Voz na TV de chamada | Baixo | — | ✅ Concluída (11/12/2026, [#45](https://github.com/Andre-Eduardo/agenda/pull/45)) | [F07](plans/F07-voz-na-tv.md) |
| [x] | F09 | Lista de espera com aviso no cancelamento | Médio | F02 (depois) | ✅ Concluída (11/12/2026, [#49](https://github.com/Andre-Eduardo/agenda/pull/49)) | [F09](plans/F09-lista-de-espera.md) |
| [x] | F10 | Filas de recuperação: faltas e retorno vencido | Médio | — | ✅ Concluída (11/12/2026, [#48](https://github.com/Andre-Eduardo/agenda/pull/48)) | [F10](plans/F10-filas-de-recuperacao.md) |
| [x] | F11 | Painel do dia com ações | Médio | F05, F10 (parcial) | ✅ Concluída (11/12/2026, [#47](https://github.com/Andre-Eduardo/agenda/pull/47)) | [F11](plans/F11-painel-do-dia.md) |
| [x] | F14 | Sessão mais segura: refresh rotativo, revogação, bloqueio por e-mail e IP | Médio | — | ✅ Concluída (11/12/2026, [#38](https://github.com/Andre-Eduardo/agenda/pull/38)) | [F14](plans/F14-sessao-segura.md) |
| [x] | F15 | Perfil por profissão | Médio | — | ✅ Concluída (11/12/2026, [#37](https://github.com/Andre-Eduardo/agenda/pull/37)) | [F15](plans/F15-perfil-por-profissao.md) |
| [x] | F16 | Tela de formulários, escalas prontas e gráfico de evolução | Médio | F15 | ✅ Concluída (11/12/2026, [#39](https://github.com/Andre-Eduardo/agenda/pull/39)) | [F16](plans/F16-formularios-e-escalas.md) |
| [x] | F18 | Série de sessões com feriados, ligada a pacote e assinatura | Médio | — | ✅ Concluída (11/12/2026, [#46](https://github.com/Andre-Eduardo/agenda/pull/46)) | [F18](plans/F18-serie-de-sessoes-e-feriados.md) |
| [x] | F19 | Atendimento simultâneo (grupo, pilates) | Médio | — | ✅ Concluída (11/12/2026, [#51](https://github.com/Andre-Eduardo/agenda/pull/51)) | [F19](plans/F19-atendimento-simultaneo.md) |
| [x] | F20 | Fisioterapia estruturada | Médio | F15, F16 | ✅ Concluída (11/12/2026, [#42](https://github.com/Andre-Eduardo/agenda/pull/42)) | [F20](plans/F20-fisioterapia-estruturada.md) |
| [x] | F21 | Documentos do CFP e do CREFITO, conselho por profissional | Médio | F15 | ✅ Concluída (11/12/2026, [#41](https://github.com/Andre-Eduardo/agenda/pull/41)) | [F21](plans/F21-documentos-cfp-crefito.md) |
| [x] | F22 | Sigilo por autor e tipos de registro do CFP na psicologia | Médio | F15 | ✅ Concluída (11/12/2026, [#40](https://github.com/Andre-Eduardo/agenda/pull/40)) | [F22](plans/F22-sigilo-psicologia.md) |
| [ ] | F25 | Criptografia do texto clínico em repouso | Alto | — | 🟡 Fase 1 concluída (11/12/2026, [#50](https://github.com/Andre-Eduardo/agenda/pull/50)) | [F25](plans/F25-criptografia-prontuario.md) |

## Para analisar depois

| ID | Feature | Referência | Observação |
| --- | --- | --- | --- |
| F01 | Confirmação pela resposta 1/2/3 no WhatsApp | SensPsi | O webhook do L2-04 já casa a resposta com o lembrete |
| F02 | Link do paciente: confirmar, remarcar, cancelar, pré-triagem | Pulse, SensPsi | Pré-requisito de F03, F17 e da versão completa de F09 |
| F03 | Agendamento online | Pulse, SensPsi | Depende de F02 |
| F04 | Pix com QR na recepção | Pulse (`server/pix.mjs`, MIT) | BR Code estático, sem PSP |
| F08 | Papel de enfermagem e classificação de risco | Pulse | |
| F12 | Cobrança por link com baixa automática (Asaas) | SensPsi | |
| F13 | Exportação de dados do paciente e anonimização (LGPD) | Pulse, SensPsi | |
| F17 | Formulário respondido pelo paciente por link | SensPsi | Depende de F02 e F16 |
| F23 | Sala de telemedicina (Google Meet) | SensPsi | |
| F24 | Mensagem de aniversário | SensPsi | |
