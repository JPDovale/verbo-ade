#!/usr/bin/env bash
set -euo pipefail

# A coleta inteira da medição de desempenho (docs/desempenho.md), na ordem: a carga sintética
# (carga.sh, com o servidor parado), a interface de produção (producao.sh, em segundo plano, até o
# GET / responder 200), os cenários (cenarios.mjs, num Chrome sem janela) e a parada do preview (que
# para o servidor que o gateway subiu). As três variáveis são as do `pnpm dev:web`.
#
# Uso: WEB_PORT=… VERBO_USER_DATA=/tmp/vsb-<id>/app VERBO_CONFIG_DIR=/tmp/vsb-<id>/verbo \
#      bash .verbo/desempenho/medir.sh <arquivo .json de saída>
: "${WEB_PORT:?falta WEB_PORT (a porta da página, em 127.0.0.1)}"
: "${VERBO_USER_DATA:?falta VERBO_USER_DATA (a pasta de dados do sandbox)}"
: "${VERBO_CONFIG_DIR:?falta VERBO_CONFIG_DIR (a pasta de configuração do sandbox)}"
saida="$(realpath -m -- "${1:?uso: medir.sh <saida.json>}")"

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
page="http://127.0.0.1:${WEB_PORT}/"

bash "${here}/carga.sh"

log="$(mktemp)"
setsid bash "${here}/producao.sh" >"${log}" 2>&1 &
preview=$!
lock="${VERBO_CONFIG_DIR}/server.lock"

# O PID do servidor do sandbox, pelo lock, se ele ainda está no ar e é deste sandbox (pelo
# VERBO_CONFIG_DIR do ambiente dele, como o .verbo/sandbox/electron.sh confere).
server_pid() {
  local pid
  [ -f "${lock}" ] || return 1
  pid="$(node -e 'process.stdout.write(String(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).pid))' "${lock}" 2>/dev/null)" || return 1
  kill -0 "${pid}" 2>/dev/null || return 1
  tr '\0' '\n' <"/proc/${pid}/environ" 2>/dev/null | grep -qxF "VERBO_CONFIG_DIR=${VERBO_CONFIG_DIR}" || return 1
  printf '%s' "${pid}"
}

# Para o preview e espera o servidor que o gateway subiu sair junto; se ele ficar (o gateway sai
# antes de terminar de pará-lo), para-o aqui: a próxima carga só roda com o servidor parado.
stop() {
  local pid
  kill -TERM -- "-${preview}" 2>/dev/null || true
  wait "${preview}" 2>/dev/null || true
  rm -f -- "${log}"
  for _ in $(seq 1 50); do
    server_pid >/dev/null || return 0
    sleep 0.2
  done
  pid="$(server_pid)" || return 0
  echo "medir: parando o servidor do sandbox que ficou no ar (PID ${pid})" >&2
  kill -TERM -- "-${pid}" 2>/dev/null || kill -TERM "${pid}" 2>/dev/null || true
}
trap stop EXIT

for _ in $(seq 1 300); do
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "${page}" || true)" = 200 ]; then break; fi
  if ! kill -0 "${preview}" 2>/dev/null; then
    echo "medir: o producao.sh saiu antes de responder:" >&2
    tail -20 "${log}" >&2
    exit 1
  fi
  sleep 1
done

node "${here}/cenarios.mjs" "${page}" "${saida}"
