# F07 — Voz na TV de chamada

**Status:** ⏳ Pendente · **Esforço:** baixo · **Referência:** Pulse (`src/pages/TvPanelPage.tsx`, uso de `window.speechSynthesis`)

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
