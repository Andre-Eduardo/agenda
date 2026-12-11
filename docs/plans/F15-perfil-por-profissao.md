# F15 — Perfil por profissão

**Status:** ⏳ Pendente · **Esforço:** médio · **Base para:** F16, F20, F21, F22 · **Referências:** Pulse (`src/lib/especialidades.ts`: rótulos SOAP, conselho e documento por especialidade), SensPsi (regras de psicologia)

## Objetivo
Um mecanismo único para que médico, fisioterapeuta e psicólogo usem o mesmo prontuário, agenda e
financeiro, mudando só o que é da profissão. Cada recurso específico entra como **configuração do
perfil**, nunca como módulo separado.

## Estado atual no agenda
- `Professional.specialty` (texto livre) e `specialtyNormalized: AiSpecialtyGroup`
  (`domain/form-template/entities/ai-specialty-group.ts`, inferido por `inferSpecialtyGroup`).
- `Record.templateType` (`SOAP`, `DAP`), `AttendanceType`, `ConductTag` genéricos
  (`domain/record/entities/record.entity.ts`).
- Formulários com seed por profissão (`prisma/seeds/form-templates.seed.ts`).
- Documentos só médicos (`ClinicalDocumentType`).

## O que fazer

### Domínio (`domain/professional-profile`)
1. `ProfessionKind`: `MEDICINE`, `PHYSIOTHERAPY`, `PSYCHOLOGY`, `NUTRITION`, `NURSING`, `OTHER`.
   Mapear a partir de `AiSpecialtyGroup` na migração (REABILITACAO → PHYSIOTHERAPY,
   SAUDE_MENTAL → PSYCHOLOGY, MEDICINA_* → MEDICINE...), com ajuste manual no cadastro.
2. `ProfessionProfile` (definição em código, versionada, não editável pela clínica no MVP):
   - `council` (`CRM`, `CREFITO`, `CRP`, `CRN`, `COREN`) e formato do registro;
   - `recordTemplate` padrão e **rótulos** das seções (SOAP de fisio: "Relato funcional",
     "Inspeção e testes", "Diagnóstico cinético-funcional", "Plano e exercícios"; DAP para psicologia);
   - `recordKinds` permitidos (F22: tipos do CFP para psicologia);
   - `conductTags` da profissão (F20: condutas de fisio);
   - `suggestedForms` (códigos de template de F16/F20);
   - `documentTypes` disponíveis (F21);
   - `confidentialByDefault` (F22: `true` para psicologia);
   - padrões de agenda: duração, `seriesDefaults` (F18).
3. `Professional` ganha `professionKind` e `council`/`councilState` (ver F21).

### API
- `GET /profession-profiles` (estático) e o perfil embutido em `ProfessionalDto` e no contexto do
  membro (`GET /clinic-members/me/modules` ou endpoint próprio). OpenAPI + client.

### Web
- Hook `useProfessionProfile(memberId)`; prontuário, formulários e documentos leem rótulos e
  opções dele. Cadastro de profissional com profissão e conselho.
- Nada de `if (profissão === ...)` espalhado: toda diferença sai do perfil.

### Testes
- Unitários do mapeamento e de cada perfil.
- Playwright: evolução de fisioterapeuta mostra os rótulos de fisio; psicólogo abre DAP.

## Critérios de aceite
- Trocar a profissão de um profissional muda rótulos, formulários sugeridos e documentos sem
  alterar outras telas.
- Médico continua com o comportamento atual (perfil MEDICINE = estado de hoje).
