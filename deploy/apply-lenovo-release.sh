#!/usr/bin/env bash
set -euo pipefail
umask 077

cd "$HOME/agenda-saude/deploy"
compose() {
    docker compose -f docker-compose.prod.yml "$@"
}

check_origin() {
    curl -fsS --max-time 10 http://127.0.0.1:8080/ -o /dev/null &&
    curl -fsS --max-time 10 http://127.0.0.1:8080/api/health | grep -E '"status"[[:space:]]*:[[:space:]]*"ok"' >/dev/null
}

if [[ ${1:-} == check ]]; then
    docker info --format '{{.Architecture}}' | grep -qx x86_64
    compose config --quiet
    printf 'SSH, Docker e Compose do Lenovo acessíveis.\n'
    exit 0
fi

if [[ $# != 4 || $1 != apply || ! $2 =~ ^[a-f0-9]{40}$ ||
    ! $3 =~ ^\.cache/agenda-deploy/release\.[a-zA-Z0-9]{8}$ || ! $4 =~ ^[a-f0-9]{64}$ ]]; then
    printf 'Parâmetros de deploy inválidos.\n' >&2
    exit 1
fi
revision=$2
staging="$HOME/$3"
checksum=$4
archive="$staging/images.tar.gz"
next_env=
rollback=false

activate() {
    compose up -d --no-build --pull never --wait --wait-timeout 180 postgres server web &&
    compose up -d --no-deps --no-build --pull never backup
}

cleanup() {
    if [[ $rollback == true ]]; then
        unset IMAGE_TAG
        printf 'O deploy falhou. Reativando as imagens anteriores. As migrações já executadas permanecem no banco.\n' >&2
        if ! activate || ! check_origin; then
            printf 'A reativação falhou. Confira os serviços e o backup no Lenovo.\n' >&2
        fi
    fi
    if [[ -n $next_env ]]; then
        rm -f -- "$next_env"
    fi
    rm -f -- "$archive"
    rmdir -- "$staging" 2>/dev/null || true
}
trap cleanup EXIT

exec 9>>.deploy.lock
if ! flock -w 90 9; then
    printf 'Outro deploy está em andamento.\n' >&2
    exit 1
fi
unset IMAGE_TAG IMAGE_REGISTRY
if ! grep -qx 'IMAGE_REGISTRY=agenda' .env || [[ $(grep -c '^IMAGE_TAG=' .env) != 1 ]]; then
    printf 'Confira IMAGE_REGISTRY=agenda e a linha IMAGE_TAG no .env do Lenovo.\n' >&2
    exit 1
fi
compose config --quiet
if grep -qx "IMAGE_TAG=$revision" .env; then
    check_origin
    printf 'A revisão %.12s já está ativa.\n' "$revision"
    exit 0
fi

printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check
docker load -i "$archive"
docker image inspect "agenda/server:$revision" "agenda/web:$revision" "agenda/backup:$revision" >/dev/null
compose exec -T backup node agenda-backup.mjs backup

next_env=$(mktemp .env.release.XXXXXXXX)
sed "s/^IMAGE_TAG=.*/IMAGE_TAG=$revision/" .env > "$next_env"
rollback=true
export IMAGE_TAG=$revision
activate
check_origin
compose exec -T backup node agenda-backup.mjs check
mv -f -- "$next_env" .env
rollback=false
compose ps
printf 'Revisão %.12s ativa no Lenovo.\n' "$revision"
