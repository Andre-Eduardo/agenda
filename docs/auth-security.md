# Segurança de autenticação

Resumo das proteções de sessão, cadastro e acesso a arquivos. Variáveis de ambiente detalhadas em
`apps/server/.env.example` (seção "Segurança").

## Segredos de sessão

`COOKIE_SECRET` (assinatura dos cookies) e `AUTH_TOKEN_SECRET` (assinatura do JWT) são
obrigatórios em produção, com pelo menos 32 caracteres e diferentes do valor de desenvolvimento.
A validação roda em `EnvConfigService.load()`, então o processo falha no startup em vez de subir
com um segredo conhecido. Fora de produção, se ausentes, caem no valor fixo de desenvolvimento.

Trocar o segredo do cookie invalida os cookies assinados. Trocar o segredo do JWT invalida os
tokens de acesso emitidos. Uma sessão com refresh válido ainda pode obter um novo JWT.

## Sessões

O login cria uma `UserSession` e define dois cookies assinados, `HttpOnly`, `SameSite=Lax` e
`Secure` em produção.

- `session.token` contém um JWT de acesso com a claim `sid`, que identifica a sessão.
  `AUTH_ACCESS_TTL` define a duração em segundos. O padrão é 900 (15 minutos).
- `session.token.refresh` contém um valor aleatório opaco, enviado pelo navegador somente ao
  caminho `/api/v1/auth/refresh`. O banco guarda apenas o hash. `AUTH_REFRESH_TTL` define o
  prazo total da sessão, contado desde o login. O padrão é 1209600 segundos (14 dias).
  O nome do refresh usa o nome do cookie de acesso (`AUTH_COOKIE_NAME`) com o sufixo `.refresh`.

`POST /auth/refresh` retorna 204 e emite os dois cookies. Cada renovação consome o refresh
anterior e conserva o mesmo `sid`. Reapresentar um refresh consumido de uma sessão ativa
revoga a família e registra `AUTH:REFRESH_REUSE` no log de auditoria. Registros de contas sem
clínica ficam sem clínica e sem membro associado.

O frontend tenta renovar a sessão ao receber um 401 e repete a requisição uma vez.
Se a renovação falhar ou a repetição também responder 401, o frontend volta ao login.

`GET /auth/sessions` lista as sessões ativas da conta autenticada. A resposta indica qual
é a sessão atual. `DELETE /auth/sessions/:id` encerra a sessão indicada da própria conta.
Sair encerra a sessão atual. Trocar ou redefinir a senha e desativar a conta ou um vínculo
de membro encerram todas as sessões da conta.

O guard e a rota de arquivos locais verificam se o `sid` pertence ao usuário e está ativo.
A instância que revoga a sessão invalida seu cache após o commit. As demais instâncias
podem levar até 60 segundos para observar a mudança. Após a atualização, sessões antigas
sem `sid` precisam de um novo login.

## Rate limit

`@RateLimit()` (`application/@shared/rate-limit`) marca a rota. O `RateLimitGuard` global, que roda
antes do `AuthGuard`, conta requisições em janelas fixas e responde 429 com `Retry-After`.

| Rota | Limites |
|------|---------|
| `POST /auth/sign-in` | 20/min por IP, mais o bloqueio progressivo abaixo |
| `POST /auth/password-reset/request` | 10 a cada 15 min por IP · 3 a cada 15 min por e-mail |
| `POST /auth/password-reset/confirm` | 10 a cada 15 min por IP |
| `POST /user/sign-up` | 10/h por IP |

O bloqueio progressivo usa o mesmo store. Cinco falhas em até 15 minutos para o mesmo
username e IP bloqueiam o par por 15 minutos a partir da quinta falha. Com 100 falhas
para a mesma conta em uma janela móvel de uma hora, o login exige concluir a recuperação
de senha, mesmo de outro IP. Essa exigência fica gravada no banco e é liberada ao
confirmar a redefinição. O username é comparado sem distinção de maiúsculas e minúsculas.

Atrás de proxy, configure `TRUST_PROXY` para o IP do cliente chegar ao guard e ao audit log.
Os contadores são por instância e usam memória. Em um deploy com várias instâncias, as
tentativas são somadas separadamente em cada instância.

## Swagger

Desligado por padrão em produção (`SWAGGER_ENABLED`). Em desenvolvimento o `openapi.json`
continua sendo gerado.

## Cadastro

`POST /user/sign-up` cria um usuário `GlobalRole.OWNER`, que pode abrir clínicas. O acesso é
controlado por `SIGN_UP_MODE`:

- `open`: qualquer um (padrão fora de produção, usado pelos testes BDD);
- `invite`: exige `inviteCode` igual a `SIGN_UP_INVITE_CODE`;
- `closed`: recusado com 403 (padrão em produção).

### Cadastro do autônomo

`POST /onboarding/solo` cria numa transação o usuário (`GlobalRole.OWNER`), a conta `SOLO`, o membro
OWNER + PROFESSIONAL, o registro profissional e a assinatura inicial (`STARTER`). Exige
`acceptTerms: true` e grava `Clinic.termsAcceptedAt` e `termsVersion`. Mesmo rate limit do sign-up
(10/h por IP). O acesso segue `SIGN_UP_SOLO_MODE` (mesmos valores; omitido, vale `SIGN_UP_MODE`), o que
permite abrir só o autônomo em produção. Tela: `/auth/sign-up`.

Membros da equipe são criados por um gestor da clínica em `POST /clinic-members/accounts`, que cria
o usuário com `GlobalRole.NONE` e o vínculo na mesma transação. `POST /clinics` recusa usuários
`GlobalRole.NONE`, então um membro não consegue abrir uma clínica própria.

## Recuperação de senha

1. `POST /auth/password-reset/request {email}` responde 204 sempre, exista ou não a conta.
   Se existir, envia por SES um link `${WEB_APP_URL}/auth/reset-password?token=...`.
2. O token é um JWT com escopo `RECOVERY` (não serve como sessão) e a claim `pwd`, uma
   impressão digital do hash atual da senha (`ObfuscatedPassword.fingerprint()`).
3. `POST /auth/password-reset/confirm {token, newPassword}` valida assinatura, validade, escopo
   e a impressão digital. Como a nova senha tem novo salt, o link funciona uma vez só e qualquer
   link anterior morre quando a senha muda.

Sem `MAIL_FROM_ADDRESS`, nada é enviado; fora de produção o link aparece no log.

Confirmar a recuperação encerra as sessões da conta e libera o login bloqueado por excesso de falhas.

## Arquivos locais (`/uploads`)

Com `STORAGE_TYPE=local`, os arquivos em `LOCAL_UPLOAD_DIR` são servidos por
`infrastructure/storage/protected-uploads.handler.ts`, montado em `setupApp`, só para quem tem
cookie de sessão válido (escopo `AUTH` e `sid` ativo). Antes eram servidos publicamente pelo
`ServeStaticModule`. A checagem é de autenticação, não de clínica: os nomes são UUIDv7, mas um
usuário de outra clínica com a URL ainda conseguiria baixar o arquivo.

## Usuário global de suporte (multiclínica)

Equivalente ao usuário de suporte do plexter: entra em qualquer clínica para avaliar a
configuração sem estar cadastrado como funcionário dela.

- **Quem é:** um usuário com `GlobalRole.SUPPORT`. Só um `SUPER_ADMIN` cria e revoga esses
  usuários (`/admin/support-users`, permissão `support-user:manage`). Revogar volta o papel para
  `NONE` e encerra as sessões abertas do usuário. O `AuthGuard` também confere o papel global
  a cada requisição feita em contexto de suporte.
- **Como entra:** `POST /support-access/clinics/:clinicId` (permissão `support-access:enter`, que
  só `SUPPORT` e `SUPER_ADMIN` têm). Como toda ação aqui precisa de um `ClinicMember` (autoria e
  auditoria), a primeira entrada cria um vínculo técnico (`ClinicMember.supportAccess = true`)
  sem papel de clínica. Ele não aparece na equipe, não ocupa vaga da licença e não entra no token
  no login: o usuário sempre escolhe a clínica de forma explícita. Se o usuário já é funcionário
  da clínica, entra pelo vínculo normal.
- **O que pode fazer:** só ler, sem dados clínicos (`SUPPORT_PERMISSIONS` em `GlobalAuthorizer`).
  Prontuário, evoluções, perfil clínico, documentos, formulários, alertas e IA ficam de fora, e o
  `PatientAccessChecker` só libera cadastro e agenda do paciente. Por segurança extra, o
  `AuthGuard` recusa (e audita) qualquer método que não seja `GET`, `HEAD` ou `OPTIONS` vindo de
  um acesso de suporte. Um `SUPER_ADMIN` que entra pelo mesmo fluxo tem acesso total.
- **Auditoria:** a entrada (`SUPPORT_ACCESS:ENTER`), a saída (`SUPPORT_ACCESS:LEAVE`, em
  `POST /support-access/leave`) e cada request feita lá dentro ficam no log de auditoria da
  própria clínica, com o vínculo de suporte como autor.
