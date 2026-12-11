# F16 — Tela de formulários, escalas prontas e gráfico de evolução

**Status:** ⏳ Pendente · **Esforço:** médio · **Depende de:** F15 · **Referências:** SensPsi (anamnese, PHQ-9, GAD-7 com pontuação e faixa), Pulse (EVA da 1ª sessão comparada à atual em `PatientDrawer360.tsx`)

## Objetivo
Publicar no web o módulo de formulários que já existe no server, com escalas padronizadas e um
gráfico da evolução das pontuações.

## Estado atual no agenda
- Server pronto: `FormTemplate`, `FormTemplateVersion`, `PatientForm` (com `responseJson`,
  `computedJson`), `FormFieldIndex`, motor de pontuação (`ScoringRule` em
  `domain/form-template/types/form-definition.types.ts`), controllers em
  `application/patient-form/controllers` e `application/form-template/controllers`.
- Seeds: anamnese médica, avaliação psicológica inicial, avaliação fisioterapêutica inicial (EVA, MRC).
- Web sem tela (`docs/mvp-features-pendentes.md`, "Documentos & Formulários").

## O que fazer

### Seeds de escalas (templates globais, `clinicId = null`)
- **EVA** (0–10) e **MRC** (0–5 por grupo) como formulários curtos reutilizáveis.
- **PHQ-9** (9 itens 0–3; faixas 0–4 mínima, 5–9 leve, 10–14 moderada, 15–19 moderadamente grave,
  20–27 grave; flag no item 9).
- **GAD-7** (7 itens 0–3; 0–4 mínima, 5–9 leve, 10–14 moderada, 15–21 grave).
- Conferir o texto oficial em português e a licença de uso das escalas antes de publicar.
- Reavaliação fisioterapêutica: mesma estrutura da avaliação inicial, outra versão do template.

### Web (módulo `patients` → aba **Formulários**)
1. Lista de formulários do paciente (status, data, pontuação e faixa).
2. **Aplicar formulário**: escolhe template (sugeridos pelo perfil de F15 primeiro), preenche,
   salva rascunho, conclui. Render dinâmico a partir do `FormDefinitionJson`.
3. Visualização do formulário concluído; opção de gerar registro no prontuário (`Record.patientFormId`).
4. **Gráfico de evolução**: para templates com pontuação, linha da pontuação por data
   (`FormFieldIndex`), com faixas de classificação ao fundo. Atalho "1ª aplicação × última".

### Server (ajustes)
- Endpoint de série temporal por paciente e template/campo, se `FormFieldIndex` não cobrir.
- Permissões: profissional aplica nos pacientes a que tem acesso; recepção não vê respostas.

### Testes
- Unitários do cálculo de faixa das escalas novas (valores limite).
- BDD: aplicar PHQ-9 e obter faixa; série temporal com 3 aplicações.
- Playwright: aplicar, concluir e ver o gráfico.

## Critérios de aceite
- Profissional aplica EVA, MRC, PHQ-9 e GAD-7 sem configuração prévia.
- O gráfico mostra a tendência de pelo menos uma escala por paciente.

## Fora do escopo
Envio para o paciente responder por link (F17, depois).
