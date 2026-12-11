# F21 — Documentos do CFP e do CREFITO, conselho por profissional

**Status:** ⏳ Pendente · **Esforço:** médio · **Depende de:** F15 · **Referências:** SensPsi (documentos da Resolução CFP nº 06/2019 com cabeçalho, data por extenso e assinatura; cópia opcional no prontuário), Pulse (relatório de fisioterapia por especialidade, `extraDocKind: "relatorio_fisio"`)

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
