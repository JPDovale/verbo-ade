#!/usr/bin/env bash
set -euo pipefail

# A interface de produção para a medição de desempenho (docs/desempenho.md): o modo web do renderer
# construído como no app (sem minificar, como o electron-vite faz com o renderer, e sem o React de
# desenvolvimento) e servido pelo `vite preview`, com o mesmo gateway do `pnpm dev:web` e as mesmas
# proteções (só 127.0.0.1, na porta fixa do WEB_PORT; o upgrade só em /__verbo, com a origem, o
# host e o token desta execução; sem CORS; cada chamada conferida contra o contrato). As três variáveis são as do `pnpm dev:web`, com as mesmas
# recusas (as do gateway: sem uma delas, com caminho relativo ou com as pastas do Verbo instalado, ele
# não sobe). O servidor do Verbo é o isolado do sandbox: o que já está no ar, ou o desta cópia, subido
# pelo gateway e parado quando o preview sai.
#
# 1. `electron-vite build`: o app (out/main, com o servidor que o gateway sobe, e out/renderer).
# 2. `vite build --config web.vite.config.mts`: a página do modo web, em out/web (só dela).
# 3. `vite preview --config web.vite.config.mts`: serve out/web em http://127.0.0.1:${WEB_PORT}/.
#
# Uso: WEB_PORT=… VERBO_USER_DATA=/tmp/vsb-<id>/app VERBO_CONFIG_DIR=/tmp/vsb-<id>/verbo \
#      bash .verbo/desempenho/producao.sh
: "${WEB_PORT:?falta WEB_PORT (a porta da página, em 127.0.0.1)}"
: "${VERBO_USER_DATA:?falta VERBO_USER_DATA (a pasta de dados do sandbox)}"
: "${VERBO_CONFIG_DIR:?falta VERBO_CONFIG_DIR (a pasta de configuração do sandbox)}"

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

pnpm exec electron-vite build
pnpm exec vite build --config web.vite.config.mts
exec pnpm exec vite preview --config web.vite.config.mts
