#!/usr/bin/env bash
# Cria ou atualiza no GitHub os labels de .github/labels.json (nome, cor e descrição).
# Não apaga nada: as áreas (area: <nome>) são abertas e podem nascer direto no GitHub.
# Uso: .github/scripts/sync-labels.sh [owner/repo]   (sem o argumento, o repositório do origin)
set -euo pipefail

file="$(dirname "$0")/../labels.json"
repo=(); [[ $# -gt 0 ]] && repo=(--repo "$1")

jq -c '.[]' "$file" | while read -r label; do
  name=$(jq -r .name <<<"$label")
  gh label create "$name" "${repo[@]}" --force \
    --color "$(jq -r .color <<<"$label")" \
    --description "$(jq -r .description <<<"$label")"
done
