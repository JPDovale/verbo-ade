#!/usr/bin/env bash
set -uo pipefail

# A janela (Electron) do Verbo ADE num sandbox: o `pnpm dev` desta cópia, com as pastas só do sandbox
# (VERBO_USER_DATA e VERBO_CONFIG_DIR, da receita) e o renderer na porta dele (RENDERER_PORT).
#
# O app de desenvolvimento sobe o servidor desta cópia solto, num grupo de processos próprio (como o
# instalado, que sobrevive à janela). Parar o sandbox manda SIGTERM ao grupo do run, que não o alcança:
# sem este script, o servidor do sandbox ficava órfão, com o socket e o lock na pasta do sandbox. Ao
# sair, por qualquer motivo, este script para o servidor pelo PID do lock da pasta de configuração do
# sandbox (`server.lock`, um JSON com o `pid`), depois de conferir que o processo é o deste sandbox.
: "${VERBO_USER_DATA:?a receita do sandbox não passou VERBO_USER_DATA}"
: "${VERBO_CONFIG_DIR:?a receita do sandbox não passou VERBO_CONFIG_DIR}"
: "${RENDERER_PORT:?o sandbox não passou RENDERER_PORT}"

# Nada do Verbo que roda os agentes: o Electron em modo Node, a pasta privada dele e o AppImage dele.
unset ELECTRON_RUN_AS_NODE VERBO_PRIVATE_DIR APPIMAGE

lock="${VERBO_CONFIG_DIR}/server.lock"
app=""

# O PID do servidor no lock, se há um lock legível.
server_pid() {
  [ -f "${lock}" ] || return 1
  node -e 'process.stdout.write(String(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).pid))' "${lock}" 2>/dev/null
}

# O processo é o servidor deste sandbox: no Linux, pelo VERBO_CONFIG_DIR do ambiente dele; fora dele,
# pela linha de comando do servidor de dev (out/main/server.js).
ours() {
  if [ -r "/proc/$1/environ" ]; then
    tr '\0' '\n' <"/proc/$1/environ" | grep -qxF "VERBO_CONFIG_DIR=${VERBO_CONFIG_DIR}"
  else
    ps -o command= -p "$1" 2>/dev/null | grep -q 'out/main/server.js'
  fi
}

# Para o servidor (e o grupo dele, que ele lidera) e espera até 6 s antes de forçar: o Verbo dá 10 s ao
# grupo do run antes do SIGKILL.
stop_server() {
  local pid
  pid="$(server_pid)" || return 0
  [ -n "${pid}" ] && kill -0 "${pid}" 2>/dev/null && ours "${pid}" || return 0
  echo "verbo · parando o servidor de dev do sandbox (PID ${pid})"
  kill -TERM -- "-${pid}" 2>/dev/null || kill -TERM "${pid}" 2>/dev/null
  for _ in $(seq 1 30); do
    kill -0 "${pid}" 2>/dev/null || return 0
    sleep 0.2
  done
  echo "verbo · o servidor não saiu em 6 s: SIGKILL"
  kill -KILL -- "-${pid}" 2>/dev/null || kill -KILL "${pid}" 2>/dev/null
}

cleanup() {
  [ -n "${app}" ] && kill -TERM "${app}" 2>/dev/null
  stop_server
}

trap cleanup EXIT
trap 'exit 143' TERM
trap 'exit 130' INT
trap 'exit 129' HUP

# Em segundo plano, com o wait: o sinal chega ao script na hora, sem esperar o pnpm acabar.
pnpm dev &
app=$!
wait "${app}"
