# F21 — Documentos do CFP e do CREFITO, conselho por profissional

**Status:** ✅ Concluída (backend; tela de emissão pendente) · **Esforço:** médio · **Depende de:** F15 · **Referências:** SensPsi (documentos da Resolução CFP nº 06/2019 com cabeçalho, data por extenso e assinatura; cópia opcional no prontuário), Pulse (relatório de fisioterapia por especialidade, `extraDocKind: "relatorio_fisio"`)

## Objetivo
Cada profissão emite os documentos que o seu conselho reconhece, com a identificação certa.

## Estado atual no agenda
- `ClinicalDocumentType`: `PRESCRIPTION`, `PRESCRIPTION_SPECIAL`, `MEDICAL_CERTIFICATE`,
  `REFERRAL`, `EXAM_REQUEST` (`domain/clinical-document/entities/clinical-document.entity.ts`).
- Templates com `layoutJson` e seed em `prisma/seeds/clinical-document-templates.seed.ts`.
- `Professional.registrationNumber` sem tipo de conselho nem UF.
- Assinatura de registros: `docs/record-signatures.md`.

## O que fazer

### Conselho por profissional
- `Professional.council` (`CRM`, `CREFITO`, `CRP`, `CRN`, `COREN`, `OTHER`), `councilState` (UF)
  e o `registrationNumber` atual. Padrão vem do perfil (F15). Validar formato por conselho.
- Cabeçalho e rodapé dos documentos usam "CRP 06/12345", "CREFITO-3 12345-F" etc.

### Tipos novos
- Psicologia (Resolução CFP nº 06/2019): `PSY_DECLARATION`, `PSY_CERTIFICATE` (atestado
  psicológico), `PSY_REPORT` (relatório psicológico), `PSY_EXPERT_REPORT` (laudo psicológico),
  `PSY_OPINION` (parecer psicológico). Cada modelo com as seções obrigatórias da resolução.
  **Conferir o texto da resolução vigente antes de fechar os modelos.**
- Fisioterapia: `PHYSIO_REPORT` (relatório fisioterapêutico), `PHYSIO_CERTIFICATE`
  (declaração de comparecimento/atestado), `REFERRAL` reaproveitado.
- O perfil (F15) define quais tipos aparecem para cada profissão; `PRESCRIPTION*` fica só para MEDICINE.

### Emissão
- Pré-preenchimento: dados do paciente, do profissional, data por extenso, período de
  atendimento (para relatório), resumo das sessões (opcional, a partir das evoluções).
- Ao emitir, gravar cópia no prontuário como registro do tipo "documento emitido" (F22 para
  psicologia), respeitando o sigilo.
- PDF pelo mesmo pipeline do `pdfmake` (`infrastructure/report/pdf`).

### Testes
- Unitários de formatação do conselho e de cada modelo (seções obrigatórias presentes).
- BDD: psicólogo não vê receituário; fisioterapeuta emite relatório com CREFITO.
- Playwright: emitir um laudo psicológico e baixar o PDF.

## Critérios de aceite
- Psicólogo emite os cinco documentos do CFP; fisioterapeuta emite relatório e declaração.
- Nenhum documento sai sem conselho, número e UF do profissional.

## Como ficou (implementação)

### Conselho por profissional
- `Professional.council` e `councilState` já existiam desde o F15. O novo
  `domain/professional-profile/entities/council-registration.ts` formata a identificação
  como sai no documento: `CRM-SP 123456`, `CRP 06/123456` (ou `CRP-UF n` sem a região no
  número), `CREFITO-3 123456-F` (ou `CREFITO/UF n` onde a região não tem UF própria),
  `CRN/BA 1234`, `COREN-RJ 555`. A sigla e a UF digitadas junto do número são removidas.
- `POST /clinical-documents/:id/generate` responde **409
  `PROFESSIONAL_COUNCIL_REGISTRATION_REQUIRED`** quando falta conselho, UF ou número.
  Cabeçalho, rodapé e assinatura do PDF usam a identificação formatada e o nome da profissão.
  A data sai por extenso com a cidade da clínica ("São Paulo, 11 de dezembro de 2026").

### Tipos novos e modelos
- `ClinicalDocumentType` ganhou `PSY_DECLARATION`, `PSY_CERTIFICATE`, `PSY_REPORT`,
  `PSY_EXPERT_REPORT`, `PSY_OPINION`, `PHYSIO_REPORT` e `PHYSIO_CERTIFICATE`
  (migration `20261211030000_clinical_document_council_types`).
- O perfil (F15) define os tipos: medicina fica com receituários, atestado, encaminhamento e
  pedido de exame; psicologia com os cinco do CFP mais encaminhamento; fisioterapia com
  relatório, declaração e encaminhamento. Tipo fora do perfil dá **400
  `DOCUMENT_TYPE_NOT_ALLOWED_FOR_PROFESSION`**.
- O `contentJson` agora é validado por tipo na criação (**400 `INVALID_DOCUMENT_CONTENT`**).
  Seções da Resolução CFP nº 06/2019:
  - todos os documentos psicológicos identificam solicitante e finalidade;
  - declaração: informações do comparecimento, sem dados de procedimento;
  - atestado: condição/finalidade, dias e CID opcionais;
  - relatório: 1. Identificação, 2. Descrição da demanda, 3. Procedimento, 4. Análise,
    5. Conclusão, referências opcionais;
  - laudo: as mesmas seções do relatório, com referências obrigatórias;
  - parecer: identificação, demanda, análise, conclusão e referências obrigatórias, sem
    procedimento.
- Fisioterapia: relatório com finalidade, período, número de sessões, diagnóstico
  fisioterapêutico, conduta, evolução e conclusão; declaração com finalidade e comparecimento.

### Sigilo e cópia no prontuário
- Documentos psicológicos seguem o F22: só quem criou cria, lê, gera o PDF e cancela
  (403 para os demais); a listagem do paciente esconde os dos outros profissionais.
- Ao gerar o PDF, quando o perfil tem o tipo de registro "documento emitido", o documento é
  copiado para o prontuário como `ISSUED_DOCUMENT`, com o sigilo da profissão
  (`AUTHOR_ONLY` na psicologia), e o documento guarda o `recordId`.

### Testes
- Unitários: formatação do conselho (`council-registration.test.ts`), seções obrigatórias por
  modelo (`create-draft.dto.test.ts`) e tipos por profissão (`profession-profile.test.ts`).
- BDD `test/features/clinical-document/council-documents.feature`: psicólogo não emite
  receituário, laudo sem referências dá 400, relatório psicológico gerado vira registro
  sigiloso, outros membros não leem nem listam documentos psicológicos, fisioterapeuta sem
  conselho recebe 409 e com CREFITO gera o relatório. `generate.feature` passou a registrar o
  CRM do médico antes de gerar.

### Pendências
- **Tela de emissão e Playwright.** O web ainda não tem nenhuma tela de documentos clínicos
  (nem para os tipos médicos que já existiam), então o teste "emitir um laudo psicológico e
  baixar o PDF" fica para quando a tela existir. Para baixar o PDF com segurança falta também
  um endpoint que entregue o arquivo checando o acesso ao documento, já que o `FileStorage`
  não tem leitura hoje.
- Pré-preenchimento do período e do resumo das sessões a partir das evoluções.
- O mapa UF → região do CREFITO cobre só RJ, SP, MG, RS, PR e SC; nas outras UFs o documento
  sai como `CREFITO/UF`.
- Validar o formato do número por conselho no cadastro do profissional.
