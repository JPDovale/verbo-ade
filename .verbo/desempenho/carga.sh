#!/usr/bin/env bash
set -euo pipefail

# A carga sintética da medição de desempenho (docs/desempenho.md), nas pastas de um sandbox: 5
# projetos (repositórios git com .verbo/verbo.yaml, em /tmp/vsb-<id>/projetos), o projects.yaml da
# pasta privada, 41 chats (um deles com 2.000 eventos), entre a pasta pessoal e os projetos, e um
# sandbox parado (o sandboxes.yaml da pasta privada) numa worktree do Projeto 1 (em
# /tmp/vsb-<id>/worktrees), ligado ao "Chat com terminal".
# Determinística (sem aleatoriedade, com datas fixas): apaga a carga de antes e a recria, então
# rodar duas vezes dá o mesmo resultado. Não precisa de conta de provedor. Roda com o servidor
# parado (o lock da pasta de configuração sem processo vivo).
#
# Uso: VERBO_CONFIG_DIR=/tmp/vsb-<id>/verbo VERBO_USER_DATA=/tmp/vsb-<id>/app bash .verbo/desempenho/carga.sh
: "${VERBO_CONFIG_DIR:?falta VERBO_CONFIG_DIR (a pasta de configuração do sandbox)}"
: "${VERBO_USER_DATA:?falta VERBO_USER_DATA (a pasta de dados do sandbox)}"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# O caminho real (sem `..` nem link simbólico), mesmo que ainda não exista, e só dentro de /tmp/vsb-*:
# nada de apagar as pastas do Verbo instalado por um caminho torto.
sandboxed() {
  local real
  real="$(realpath -m -- "$1")"
  case "${real}" in
    /tmp/vsb-*/?*) ;;
    *)
      echo "carga: recusado, ${1} (${real}) não está numa pasta de sandbox (/tmp/vsb-<id>/...)" >&2
      return 1
      ;;
  esac
  printf '%s' "${real}"
}

config="$(sandboxed "${VERBO_CONFIG_DIR}")"
user_data="$(sandboxed "${VERBO_USER_DATA}")"

# A raiz do sandbox (/tmp/vsb-<id>): a das duas pastas, que precisam ser do mesmo sandbox.
root="$(printf '%s' "${config}" | cut -d/ -f1-3)"
if [ "$(printf '%s' "${user_data}" | cut -d/ -f1-3)" != "${root}" ]; then
  echo "carga: recusado, VERBO_CONFIG_DIR e VERBO_USER_DATA são de sandboxes diferentes" >&2
  exit 1
fi
projects="${root}/projetos"
worktrees="${root}/worktrees"
worktree="${worktrees}/projeto-1-terminal"

# O servidor parado: um lock com um processo vivo é um servidor no ar, que leria a carga pela metade.
lock="${config}/server.lock"
if [ -f "${lock}" ]; then
  pid="$(node -e 'process.stdout.write(String(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).pid))' "${lock}" 2>/dev/null || true)"
  if [ -n "${pid}" ] && kill -0 "${pid}" 2>/dev/null; then
    echo "carga: recusado, o servidor do sandbox está no ar (PID ${pid}); pare o sandbox antes" >&2
    exit 1
  fi
fi

rm -rf -- "${config}/chats" "${projects}" "${worktrees}" "${user_data}/private/projects.yaml" \
  "${user_data}/private/sandboxes.yaml"
mkdir -p -- "${config}" "${projects}" "${worktrees}"

node "${here}/carga.mjs" "${config}" "${user_data}" "${projects}" "${worktree}"

# Cada projeto é um repositório git com um commit só, de autor e data fixos (o mesmo hash sempre).
export GIT_AUTHOR_NAME="Carga Sintetica" GIT_AUTHOR_EMAIL="carga@verbo.invalid"
export GIT_COMMITTER_NAME="Carga Sintetica" GIT_COMMITTER_EMAIL="carga@verbo.invalid"
export GIT_AUTHOR_DATE="2026-11-01T09:00:00Z" GIT_COMMITTER_DATE="2026-11-01T09:00:00Z"
for project in "${projects}"/projeto-*; do
  git -C "${project}" init -q -b main
  git -C "${project}" config user.name "Carga Sintetica"
  git -C "${project}" config user.email "carga@verbo.invalid"
  git -C "${project}" config commit.gpgsign false
  git -C "${project}" add -A
  git -C "${project}" commit -q --no-verify -m "chore: carga sintética"
  echo "carga: ${project} em $(git -C "${project}" rev-parse --short HEAD)"
done

# A worktree do sandbox da carga: uma branch fixa do commit do Projeto 1, no caminho do
# sandboxes.yaml (o repositório e a pasta de antes já saíram acima; o prune limpa o que sobrar).
git -C "${projects}/projeto-1" worktree prune
git -C "${projects}/projeto-1" worktree add -q -b carga/terminal "${worktree}" main
echo "carga: ${worktree} em $(git -C "${worktree}" rev-parse --short HEAD) (carga/terminal)"
