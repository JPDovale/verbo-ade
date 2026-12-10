#!/usr/bin/env bash
set -euo pipefail

# Tudo commitado, pelo menos um commit novo sobre a base (que vem do Verbo ADE, em VERBO_BASE) e cada
# mensagem da branch (sem os merges) em Conventional Commits, com a primeira linha de até 100
# caracteres: a mesma checagem do hook commit-msg do repositório (.quality/hooks/commit-msg, que roda o
# `commit-msg` de tools/quality). Um commit feito sem o hook (outro core.hooksPath, --no-verify) para aqui.
base="${VERBO_BASE:?o Verbo ADE não passou a base (VERBO_BASE)}"
cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "Há mudanças sem commit:"
  git status --short
  exit 1
fi
ahead="$(git rev-list --count "origin/${base}..HEAD")"
if [ "${ahead}" -eq 0 ]; then
  echo "Nenhum commit novo sobre ${base}."
  exit 1
fi

# A checagem compilada do hook; sem ela (a cópia ainda sem o setup), compila antes.
[ -f tools/quality/dist/entries/cli.js ] || pnpm -s quality:build

mensagem="$(mktemp)"
trap 'rm -f "${mensagem}"' EXIT
falhas=0
for commit in $(git rev-list --no-merges --reverse "origin/${base}..HEAD"); do
  git log -1 --format=%B "${commit}" >"${mensagem}"
  if ! saida="$(node tools/quality/dist/entries/cli.js commit-msg "${mensagem}")"; then
    echo "${commit:0:12} $(git log -1 --format=%s "${commit}")"
    echo "${saida}" | sed 's/^/  /'
    falhas=$((falhas + 1))
  fi
done
if [ "${falhas}" -gt 0 ]; then
  echo "${falhas} mensagem(ns) fora do padrão: reescreva-as antes de devolver (a última, com git commit --amend;"
  echo "as de antes, refazendo os commits sobre a base)."
  exit 1
fi
echo "${ahead} commit(s) sobre ${base}, sem mudanças soltas, mensagens em Conventional Commits."
