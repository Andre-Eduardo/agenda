#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ ${1:-} == --help ]]; then
    printf 'Uso: pnpm deploy:lenovo [referência Git]\n     pnpm deploy:lenovo --check\n'
    exit 0
fi
if (( $# > 1 )) || [[ ${1:-} == -* && ${1:-} != --check ]]; then
    printf 'Informe uma referência Git ou use --check.\n' >&2
    exit 1
fi

host=${AGENDA_DEPLOY_HOST:-100.88.193.3}
user=${AGENDA_DEPLOY_USER:-andre}
identity=${AGENDA_DEPLOY_KEY:-$HOME/.ssh/agenda-lenovo}
known_hosts=${AGENDA_DEPLOY_KNOWN_HOSTS:-$HOME/.ssh/agenda-lenovo_known_hosts}
if [[ ! $host =~ ^[a-zA-Z0-9.:_-]+$ || ! $user =~ ^[a-z_][a-z0-9_-]*$ ]]; then
    printf 'Host ou usuário SSH inválido.\n' >&2
    exit 1
fi
if [[ ! -r $identity || ! -r $known_hosts ]]; then
    printf 'Configure a chave SSH de deploy e o arquivo known_hosts do Lenovo.\n' >&2
    exit 1
fi

work=$(mktemp -d /tmp/agenda-build.XXXXXXXX)
ssh_config="$work/ssh.conf"
staging=
cleanup() {
    if [[ -n $staging ]]; then
        ssh -T -F "$ssh_config" agenda-lenovo "rm -f -- '$staging/images.tar.gz'; rmdir -- '$staging'" >/dev/null 2>&1 || true
    fi
    ssh -F "$ssh_config" -O exit agenda-lenovo >/dev/null 2>&1 || true
    rm -rf -- "$work"
}
trap cleanup EXIT
cat > "$ssh_config" <<EOF
Host agenda-lenovo
    HostName $host
    User $user
    IdentityFile "$identity"
    UserKnownHostsFile "$known_hosts"
    StrictHostKeyChecking yes
    IdentitiesOnly yes
    BatchMode yes
    ConnectTimeout 20
    ConnectionAttempts 2
    ServerAliveInterval 15
    ServerAliveCountMax 4
    ControlMaster auto
    ControlPersist 60
    ControlPath $work/ssh
EOF

ssh -T -F "$ssh_config" agenda-lenovo 'bash -s -- check' < deploy/apply-lenovo-release.sh
if [[ ${1:-} == --check ]]; then
    exit 0
fi

revision=$(git rev-parse --verify --end-of-options "${1:-HEAD}^{commit}")
context="$work/source"
mkdir "$context"
git archive "$revision" | tar -x -C "$context"

printf 'Compilando as imagens Linux amd64 da revisão %.12s.\n' "$revision"
docker build --platform linux/amd64 -f "$context/apps/server/Dockerfile" -t "agenda/server:$revision" "$context"
docker build --platform linux/amd64 -f "$context/apps/web/Dockerfile" -t "agenda/web:$revision" "$context"
docker build --platform linux/amd64 -f "$context/ops/backup/Dockerfile" -t "agenda/backup:$revision" "$context"

archive="$work/images.tar.gz"
docker image save --platform linux/amd64 "agenda/server:$revision" "agenda/web:$revision" "agenda/backup:$revision" | gzip -1 > "$archive"
checksum=$(sha256sum "$archive")
checksum=${checksum%% *}

allocated=$(ssh -T -F "$ssh_config" agenda-lenovo 'umask 077
    mkdir -p .cache/agenda-deploy
    mktemp -d .cache/agenda-deploy/release.XXXXXXXX')
if [[ ! $allocated =~ ^\.cache/agenda-deploy/release\.[a-zA-Z0-9]{8}$ ]]; then
    printf 'O Lenovo retornou um diretório de transferência inválido.\n' >&2
    exit 1
fi
staging=$allocated
printf 'Enviando as imagens para o Lenovo.\n'
send_images() {
    rsync -e "ssh -F $ssh_config" --append-verify --progress "$archive" "agenda-lenovo:$staging/images.tar.gz"
}
send_images || send_images
ssh -T -F "$ssh_config" agenda-lenovo "bash -s -- apply '$revision' '$staging' '$checksum'" < deploy/apply-lenovo-release.sh
staging=
