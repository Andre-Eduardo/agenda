# F20 — Fisioterapia estruturada

**Status:** ✅ Concluída (contador de sessões aguarda o F18) · **Esforço:** médio · **Depende de:** F15, F16 (e usa F18 para o contador de sessões) · **Referências:** Pulse (`src/lib/especialidades.ts`: `FisioData`, `GoniometriaItem`, `ForcaMrcItem`, `TesteEspecialItem`, `FISIO_CONDUTAS`, `FISIO_GONIOMETRIA_PRESETS`; MIT), ZenFisio (`clinical_assessments` com avaliação inicial e reavaliação, testes funcionais, diagnóstico fisioterapêutico e objetivos)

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

## Como ficou (implementação)

### Campos estruturados
- Quatro tipos novos no motor de formulários (`FormFieldType`): `goniometry`, `muscle_strength`,
  `special_tests` e `body_map`. A resposta vai em `valueJson` como lista de linhas e é validada
  no servidor (`domain/form-template/catalog/physiotherapy-fields.ts`): graus de 0 a 360, MRC
  inteiro de 0 a 5, resultado positivo/negativo/inconclusivo, regiões e tipos de dor conhecidos,
  EVA inteira de 0 a 10.
- Presets no servidor, servidos em `GET /form-templates/physiotherapy-presets`: oito
  articulações com movimentos e valores de referência (Marques, "Manual de goniometria";
  **conferir com a literatura antes de mudar**), 16 grupos musculares, testes especiais por
  região, 33 regiões do mapa (frente e costas) e 7 tipos de dor.
- Indexação: cada linha numérica vira uma entrada do `FormFieldIndex` com id
  `<campo>.<chave>`: `adm.joelho_flexao_d` (graus), `forca.extensores_joelho_d` (MRC) e
  `mapa_dor.max_intensity` (maior dor marcada).

### Modelos
- O catálogo ganhou `revision`: quando a revisão sobe, o instalador publica uma versão nova do
  modelo (a versão antiga continua valendo para os formulários já aplicados).
- **Avaliação fisioterapêutica inicial** (revisão 2): queixa e história, EVA e mapa da dor,
  goniometria, força por grupo, testes especiais, função e testes funcionais, diagnóstico
  fisioterapêutico, objetivos, frequência e número de sessões previsto.
- **Reavaliação** (revisão 2): os mesmos campos estruturados, para comparar com a inicial.
- **Evolução de sessão** (`evolucao_sessao_fisioterapia`, nova): EVA do dia, condutas
  (obrigatório), resposta ao tratamento, observações e exercícios domiciliares. Cinco campos,
  pensada para caber em menos de um minuto.

### Condutas
- `ConductTag` ganhou 13 condutas de fisioterapia (cinesioterapia, terapia manual, liberação
  miofascial, eletroterapia/TENS, ultrassom, laser, crio, termo, bandagem, pilates clínico, treino
  proprioceptivo, mobilização neural, exercícios domiciliares). Migration
  `20261211040000_physiotherapy_conduct_tags`.
- Só o perfil PHYSIOTHERAPY (versão 3) as oferece; medicina ficou com as seis condutas gerais
  (antes recebia `Object.values(ConductTag)`).

### Comparativo
- `GET /patients/:patientId/forms/measurements?fieldIds=` devolve as séries numéricas dos
  formulários concluídos do paciente (com checagem de clínica e de acesso ao paciente).
- Na página de formulários do paciente, o card "Comparativo: avaliação inicial × última medida"
  mostra primeira e última medida de dor, ADM e força, com a diferença. A tela não pergunta a
  profissão: mostra o que os formulários produziram.

### Tela
- `PhysioFields.tsx`: editor e leitura de cada campo estruturado. O mapa corporal é SVG próprio
  (frente e costas), cada região é um botão acessível; a cor segue a intensidade.

### Correção de segurança encontrada no caminho
- `GET /patients/:patientId/form-field-index` ignorava o paciente e a clínica e devolvia o
  índice de todos os pacientes de todas as clínicas; `GET /form-field-index/search` também não
  filtrava a clínica. As duas rotas agora filtram pela clínica do usuário (e a primeira pelo
  paciente).

### Testes
- Unitários: validação e indexação dos campos (`physiotherapy-fields.test.ts`), publicação de
  nova revisão no instalador, condutas por perfil.
- BDD `test/features/patient-form/physiotherapy.feature`: perfil oferece a evolução de sessão,
  goniometria inválida dá 400, avaliação → 3 evoluções → reavaliação gera as séries de EVA,
  ADM, força e mapa, e o registro guarda as condutas de fisioterapia.
- Playwright `tests/forms/physiotherapy.test.ts`: marcar regiões no mapa e ver o resumo no
  formulário concluído.

### Pendências
- **Contador de sessões** ("Sessão 4 de 10" e sugestão de reavaliação na última): depende do
  `seriesIndex` do F18. O número de sessões previsto já fica na avaliação inicial
  (`total_sessoes`).
- Gráfico de linha de ADM (hoje o comparativo é tabela; a EVA já tem o gráfico do F16 quando
  aplicada pela escala).
- Revisar os valores de referência da goniometria e a lista de testes especiais com um
  fisioterapeuta.
