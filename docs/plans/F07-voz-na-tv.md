# F07 — Voz na TV de chamada

**Status:** ✅ Concluída (11/12/2026, [#45](https://github.com/Andre-Eduardo/agenda/pull/45)) · **Esforço:** baixo · **Referência:** Pulse (`src/pages/TvPanelPage.tsx`, uso de `window.speechSynthesis`)

## Objetivo
Além do som de aviso, a TV fala o nome e o destino em português ("Maria S., consultório 2").

## Estado atual no agenda
- Painel público em `apps/web/src/views/modules/patient-call/pages/display` e
  `components/Display`. Configuração em `components/PanelSettings` (som, duração, últimas chamadas).
- Já existe a ação inicial **Ativar som** para a política de autoplay.

## O que fazer
1. Configuração do painel: novo campo `voiceEnabled` (padrão desligado) e `voiceTemplate`
   opcional (padrão `"{nome}, {destino}"`). Migration + DTO + OpenAPI + client.
2. Na TV, ao receber uma chamada nova (ou rechamada), após o som de aviso:
   `speechSynthesis.cancel()` e `speak()` com `lang = 'pt-BR'` (ou o idioma do painel), escolhendo
   uma voz do idioma quando houver. Repetir uma vez, como o Pulse faz.
3. Privacidade: falar só o que a TV já mostra (primeiro nome e inicial, se for a regra do painel).
4. Fallback silencioso quando o navegador não tem `speechSynthesis`.

## Testes
- Unitário do componente com `speechSynthesis` simulado: fala uma vez por chamada, não repete em
  re-render, não fala com `voiceEnabled = false`.
- Playwright: configuração salva e aparece no painel.

## Critérios de aceite
- Com a opção ligada, cada chamada é falada em português depois do som.

## Como ficou

- **Configuração:** `patient_call_panel` ganhou `voice_enabled` (padrão desligado) e `voice_template` (até 120
  caracteres; vazio = `"{nome}, {destino}"`). Migration `20261211070000_patient_call_voice`. `PUT
  /patient-call/settings` aceita os dois campos (`voiceEnabled` é opcional e vale `false` se omitido), e
  `GET /patient-call/display` os devolve para a TV.
- **TV** (`pages/display`): quando chega uma chamada nova ou uma rechamada (a chave é o `expiresAt` do anúncio),
  espera o som de aviso (600 ms) e fala a frase duas vezes com `speechSynthesis`, no idioma da tela (voz do idioma
  exato, senão do mesmo idioma-base). Re-render não repete. O botão **Ativar som** também aparece só com a voz
  ligada, porque a primeira fala precisa de um clique (política de autoplay).
- **Privacidade:** a frase usa só o `patientName` e o `destination` que a TV já mostra.
- **Sem suporte:** sem `speechSynthesis` a TV fica em silêncio. A configuração avisa que o navegador não tem voz.
- **Configuração no web:** opção "Falar o nome e o destino depois do aviso", campo da frase e botão **Ouvir exemplo**.
- **Testes:** Vitest de `utils/voice.ts` (frase, escolha da voz, fala uma vez por chamada, silêncio sem suporte);
  BDD em `patient-call/queue-and-display.feature` (configuração chega à TV e volta ao padrão); Playwright
  `tests/settings/patient-call-voice.test.ts`.

### Pendências

- A pronúncia depende das vozes instaladas na TV. Abreviações como "Dr." são lidas pelo navegador do jeito dele.
