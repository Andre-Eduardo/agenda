# Deploy no Lenovo

O Lenovo recebe imagens Docker Linux amd64 prontas pelo SSH do Tailscale. Ele roda o Docker Compose, aplica as migrações do Prisma e continua servindo o site pelo Cloudflare Tunnel.

## Deploy a partir deste PC

```bash
corepack pnpm deploy:lenovo --check
corepack pnpm deploy:lenovo
```

O primeiro comando só verifica o SSH, o Docker e o Compose. O segundo compila o commit atual a partir dos três Dockerfiles, transfere as imagens e faz o deploy. Para publicar outra revisão já disponível no Git, passe a referência:

```bash
corepack pnpm deploy:lenovo master
```

Se o `pnpm` já estiver instalado e funcionando, também pode chamar `pnpm deploy:lenovo` diretamente. O build usa só os arquivos do commit indicado. As chaves padrão são `~/.ssh/agenda-lenovo` e `~/.ssh/agenda-lenovo_known_hosts`. Para outra estação, defina `AGENDA_DEPLOY_HOST`, `AGENDA_DEPLOY_USER`, `AGENDA_DEPLOY_KEY` e `AGENDA_DEPLOY_KNOWN_HOSTS` conforme necessário.

O script usa o Compose e os arquivos de ambiente que já estão no Lenovo, em `~/agenda-saude/deploy`. Antes de atualizar os contêineres, grava um backup local criptografado. Só após as verificações da aplicação e do backup ele registra a nova tag no `.env`. Em caso de falha, tenta reativar as imagens anteriores. Migrações já aplicadas exigem recuperação separada se forem incompatíveis com a versão anterior.

## Deploy automático a cada push na master

O workflow `Deploy Lenovo` usa um runner hospedado do GitHub. O código e as imagens são processados no runner e as imagens seguem diretamente para o Lenovo pelo Tailscale.

1. Na política do Tailscale, crie a tag `tag:agenda-deploy` e permita que ela acesse somente o SSH do Lenovo. Confira se grants mais amplos existentes também alcançam a nova tag.
2. No Tailscale, crie uma identidade federada OIDC para GitHub Actions com a tag `tag:agenda-deploy` e o escopo **Auth Keys → Write**. Restrinja o subject a `repo:Andre-Eduardo/agenda:ref:refs/heads/master`.
3. Gere uma chave OpenSSH exclusiva para o workflow e autorize a chave pública no `~/.ssh/authorized_keys` de `andre` no Lenovo, com a opção `restrict`. Use como `known_hosts` a entrada do Lenovo já verificada no PC.
4. No GitHub, em **Settings → Secrets and variables → Actions**, salve a chave privada exclusiva no secret `AGENDA_DEPLOY_SSH_KEY`. Preencha as variáveis abaixo.

| Variável | Valor |
| --- | --- |
| `TS_CLIENT_ID` | Client ID da identidade federada no Tailscale |
| `TS_AUDIENCE` | Audience da mesma identidade |
| `AGENDA_DEPLOY_HOST` | IP do Lenovo no Tailscale |
| `AGENDA_DEPLOY_USER` | `andre` |
| `AGENDA_DEPLOY_KNOWN_HOSTS` | Linha verificada do `known_hosts` para o IP acima |
| `AGENDA_LENOVO_DEPLOY` | `true` para ativar o job |

Com o workflow na `master` e as variáveis configuradas, inicie o primeiro deploy pela aba **Actions → Deploy Lenovo → Run workflow**. Os próximos pushes na `master` disparam o deploy automaticamente.
