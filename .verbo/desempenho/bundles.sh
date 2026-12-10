#!/usr/bin/env bash
set -euo pipefail

# Os bundles do renderer do app, para a medição de desempenho (docs/desempenho.md): roda o
# `electron-vite build` (o mesmo do app) e lista out/renderer/assets, cada arquivo com o tamanho cru e
# com gzip (nível 9, sem nome nem data: o mesmo número sempre), e no fim os totais de JS e de CSS, a
# contagem de chunks (os .js) e o maior chunk.
#
# Uso: bash .verbo/desempenho/bundles.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

pnpm exec electron-vite build >/dev/null

assets=out/renderer/assets
gzipped() { gzip -9 -n -c -- "$1" | wc -c; }

printf '%-64s %12s %12s\n' 'arquivo' 'bytes' 'gzip'
js=0 js_gz=0 css=0 css_gz=0 chunks=0 biggest=0 biggest_name='-'
while IFS= read -r file; do
  raw="$(wc -c <"${file}")"
  gz="$(gzipped "${file}")"
  name="${file#"${assets}/"}"
  printf '%-64s %12d %12d\n' "${name}" "${raw}" "${gz}"
  case "${name}" in
    *.js)
      js=$((js + raw)) js_gz=$((js_gz + gz)) chunks=$((chunks + 1))
      if [ "${raw}" -gt "${biggest}" ]; then biggest="${raw}" biggest_name="${name}"; fi
      ;;
    *.css) css=$((css + raw)) css_gz=$((css_gz + gz)) ;;
  esac
done < <(find "${assets}" -type f | LC_ALL=C sort)

echo
printf '%-64s %12d %12d\n' 'total JS' "${js}" "${js_gz}"
printf '%-64s %12d %12d\n' 'total CSS' "${css}" "${css_gz}"
printf '%-64s %12d\n' 'chunks (.js)' "${chunks}"
printf '%-64s %12d\n' "maior chunk (${biggest_name})" "${biggest}"
