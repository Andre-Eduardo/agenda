# F20 — Fisioterapia estruturada

**Status:** ⏳ Pendente · **Esforço:** médio · **Depende de:** F15, F16 (e usa F18 para o contador de sessões) · **Referências:** Pulse (`src/lib/especialidades.ts`: `FisioData`, `GoniometriaItem`, `ForcaMrcItem`, `TesteEspecialItem`, `FISIO_CONDUTAS`, `FISIO_GONIOMETRIA_PRESETS`; MIT), ZenFisio (`clinical_assessments` com avaliação inicial e reavaliação, testes funcionais, diagnóstico fisioterapêutico e objetivos)

## Objetivo
Dar ao fisioterapeuta registro estruturado e comparável sessão a sessão, dentro do prontuário único.

## Estado atual no agenda
- Seed `avaliacao_fisioterapeutica_inicial` com queixa, CID, local da dor (texto), EVA, limitações,
  ADM (texto), MRC e objetivos.
- `ConductTag` genérico; sem contador de sessões.

## O que fazer
1. **Tipos de campo novos no motor de formulários** (`FormFieldType`):
   - `goniometry`: linhas de articulação, movimento, lado, graus medidos e referência, com presets
     (ombro, cotovelo, punho, quadril, joelho, tornozelo, coluna; conferir os valores de referência
     com a literatura antes de publicar).
   - `muscle_strength`: grupo, lado, grau MRC 0–5.
   - `special_tests`: nome do teste, lado, positivo/negativo/inconclusivo, observação, com lista
     sugerida por região.
   - `body_map`: mapa 2D (frente e costas) clicável que grava regiões, intensidade (EVA) e tipo
     de dor. SVG próprio, sem modelos 3D.
   - Os campos numéricos entram no `FormFieldIndex` para o gráfico de F16.
2. **Templates**: avaliação inicial revisada (com os campos acima), **reavaliação** (mesma estrutura,
   compara com a anterior) e **evolução de sessão curta** (EVA do dia, condutas, resposta, exercícios
   domiciliares).
3. **Condutas de fisio** no perfil PHYSIOTHERAPY de F15 (cinesioterapia, terapia manual, liberação
   miofascial, eletroterapia/TENS, ultrassom, laser, crio, termo, bandagem, pilates clínico,
   treino proprioceptivo, mobilização neural).
4. **Contador de sessões**: o registro mostra "Sessão 4 de 10" a partir de `seriesIndex` (F18) ou
   do pacote; na última sessão, sugerir reavaliação.
5. **Comparativo**: na ficha, EVA e ADM da avaliação inicial × última sessão (gráfico de F16).

## Testes
- Unitários dos novos tipos de campo (validação, indexação).
- BDD: avaliação → 3 evoluções → reavaliação, série temporal de EVA.
- Playwright: marcar regiões no mapa e ver o resumo no registro.

## Critérios de aceite
- Uma evolução de sessão é registrada em menos de 1 minuto com EVA, condutas e exercícios.
- A reavaliação mostra a diferença de ADM e força em relação à avaliação inicial.
