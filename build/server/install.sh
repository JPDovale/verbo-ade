#!/bin/sh
# Instala o servidor do Verbo ADE sem interface (headless) para o usuário que roda este script:
#
#   1. copia este pacote para ~/.local/share/verbo-ade-server/<versão>;
#   2. aponta ~/.local/share/verbo-ade-server/current para ela;
#   3. instala o serviço do systemd do usuário (verbo-ade.service, com linger) e sobe o servidor.
#
# Não pede root nem mexe fora da pasta do usuário. Rodar de novo (a mesma versão ou uma nova) troca
# a versão e reinicia o serviço; os dados (~/.config/Verbo ADE/private e ~/.verbo-ade) ficam.
set -eu

here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
root=$HOME/.local/share/verbo-ade-server
unit=$HOME/.config/systemd/user/verbo-ade.service

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

[ "$(uname -s)" = Linux ] || fail "Este pacote é para Linux (aqui: $(uname -s))."
[ "$(uname -m)" = x86_64 ] || fail "Este pacote é para x86_64 (aqui: $(uname -m))."
[ -x "$here/bin/node" ] && [ -f "$here/out/main/server.js" ] ||
  fail "Pacote incompleto em $here: rode o install.sh de dentro da pasta extraída."

version=$(sed -n 's/^ *"version": *"\([^"]*\)".*$/\1/p' "$here/package.json" | head -n 1)
[ -n "$version" ] || fail "Sem a versão em $here/package.json."

# O app do Verbo ADE instala um serviço com o mesmo nome, para o servidor dele, nas mesmas pastas:
# nesta máquina o servidor já existe, e a interface de outra máquina chega nele pelo app instalado.
if [ -f "$unit" ] && ! grep -q "/verbo-ade-server/" "$unit"; then
  fail "Esta máquina já tem o servidor do Verbo ADE instalado pelo app ($unit). Nada foi mudado."
fi

command -v systemctl >/dev/null 2>&1 ||
  fail "Sem systemctl: este instalador usa o systemd do usuário. Nada foi mudado."

target=$root/$version
mkdir -p "$root"
if [ "$here" != "$target" ]; then
  # A cópia entra inteira ou não entra: primeiro ao lado, depois no lugar.
  rm -rf "$target.new"
  cp -RPp "$here" "$target.new"
  rm -rf "$target"
  mv "$target.new" "$target"
fi
ln -sfn "$version" "$root/current"

launcher=$root/current/bin/verbo-ade-server
if ! "$launcher" install; then
  printf '%s\n' \
    "" \
    "O servidor foi copiado para $target, mas o serviço do systemd não pôde ser instalado." \
    "Sem ele, rode o servidor por conta própria (e mantenha-o rodando):" \
    "  $launcher serve" >&2
  exit 1
fi

printf '%s\n' \
  "" \
  "Servidor do Verbo ADE $version instalado em $target." \
  "O serviço do usuário está ligado e sobe com a máquina:" \
  "  systemctl --user status verbo-ade.service" \
  "" \
  "Para usar esta máquina pela interface do Verbo ADE do seu computador:" \
  "  1. Confira que você entra nela por ssh com chave, sem senha:" \
  "       ssh $(id -un)@$(uname -n)" \
  "  2. Na interface: Configurações → Máquinas → adicione esta máquina com esse endereço." \
  "" \
  "A interface chama, pelo ssh: ~/.local/share/verbo-ade-server/current/bin/verbo-ade-server pipe" \
  "Para tirar: $launcher uninstall && rm -rf $root"
