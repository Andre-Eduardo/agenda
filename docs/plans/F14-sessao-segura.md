# F14 — Sessão mais segura: refresh rotativo, revogação, bloqueio por e-mail e IP

**Status:** ✅ Concluída em 11/12/2026 · **Esforço:** médio · **Referência:** SensPsi (README, seção "Segurança": token de acesso de 15 min, refresh rotativo com detecção de reuso, bloqueio por e-mail + IP) e Pulse (`server/security.mjs`: auditoria encadeada por hash)

## Objetivo
Hoje a sessão é um JWT de 24 h num cookie assinado, sem registro no servidor
(`infrastructure/auth/jwt/json-web-token.provider.ts`, `AUTH_TOKEN_EXPIRATION` em
`infrastructure/config/env.config.service.ts`). Não dá para derrubar uma sessão específica, e um
token vazado vale até expirar. Logout só limpa o cookie.

## O que fazer

### Dados
- `UserSession`: `id`, `userId`, `refreshTokenHash`, `familyId`, `createdAt`, `lastUsedAt`,
  `expiresAt` (ex.: 14 dias), `revokedAt`, `revokedReason`, `ip`, `userAgent`.

### Fluxo
1. Sign-in cria a sessão e emite dois cookies httpOnly + Secure + SameSite:
   - **access** (JWT curto, 15 min, com `sid` = id da sessão);
   - **refresh** (opaco, aleatório, só o hash no banco, `Path=/api/v1/auth/refresh`).
2. `POST /auth/refresh`: valida o hash, **rotaciona** (novo refresh, o antigo vira inválido) e emite
   novo access. Reuso de um refresh já rotacionado → revoga toda a família e grava no audit log
   (`AUTH:REFRESH_REUSE`).
3. `AuthGuard` checa `sid` contra um cache curto (ex.: 60 s) de sessões revogadas, para que a
   revogação valha antes do access expirar.
4. Revogar sessões: logout (a atual), troca e reset de senha (todas), desativação do usuário ou do
   membro (todas), e endpoint `GET/DELETE /auth/sessions` para o usuário ver e encerrar as suas.
5. Bloqueio progressivo: 5 senhas erradas no mesmo username + IP → bloqueio de 15 min só para
   esse par (não trava o dono da conta de outro IP); 100 falhas por username em 1 h, de qualquer
   IP → exige reset. Somar ao `@RateLimit()` atual (`docs/auth-security.md`), no mesmo store.
6. Web: interceptor do Axios (client gerado) tenta `/auth/refresh` uma vez no 401 e repete a
   requisição; em falha, vai para o login.

### Auditoria (opcional, mesma entrega)
- Encadear o audit log por hash (`prev_hash`, `entry_hash`) como o Pulse e expor
  `GET /audit-logs/verify` para OWNER. Avaliar o custo com `docs/audit-log.md`.

### Testes
- Unitários: rotação, reuso, expiração, bloqueio por par.
- BDD: logout invalida o token antigo; troca de senha derruba outras sessões; reuso revoga a família.
- Playwright: sessão continua ativa depois de 15 min (refresh transparente).

### Docs
Atualizar `docs/auth-security.md` e `.env.example` (`AUTH_ACCESS_TTL`, `AUTH_REFRESH_TTL`).

## Critérios de aceite
- Sessão encerrada no servidor perde acesso em até 60 s.
- Nenhum refresh é aceito duas vezes.

## Notas da implementação
- A auditoria encadeada por hash (seção opcional) ficou de fora desta entrega.
- O `AuthGuard` consulta a sessão no banco a cada requisição em vez de um cache de 60 s:
  a revogação vale na hora, ao custo de uma leitura por requisição autenticada.
- Sessões emitidas antes da F14 (JWT sem `sid`) exigem novo login.
- O teste Playwright de refresh transparente foi listado, mas não rodou ponta a ponta.
