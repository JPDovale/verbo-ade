#!/bin/sh
# O servidor do Verbo ADE sem interface (headless): roda o server.js deste pacote com o Node que
# veio junto, sem precisar de nada instalado na máquina.
#
#   verbo-ade-server serve       roda o servidor (o padrão; é o que o serviço do sistema chama)
#   verbo-ade-server install     instala o serviço do systemd do usuário (pelo `current`, quando o
#                                pacote é o instalado) e sobe o servidor
#   verbo-ade-server uninstall   tira o serviço
#   verbo-ade-server pipe        liga a entrada e a saída ao socket local do servidor (é o que a
#                                interface de outra máquina chama pelo ssh)
#
# Nada é escrito no stdout aqui: no `pipe`, ele só leva os bytes do servidor.

# Acha a pasta do pacote a partir deste arquivo, mesmo chamado por um atalho (o `current`).
self=$0
while [ -L "$self" ]; do
  link=$(readlink -- "$self")
  case $link in
    /*) self=$link ;;
    *) self=$(dirname -- "$self")/$link ;;
  esac
done
here=$(CDPATH='' cd -- "$(dirname -- "$self")/.." && pwd -P) || exit 1

# O ambiente de um terminal aberto pelo app do Verbo ADE não é o deste servidor: com APPIMAGE (e o
# APPDIR da montagem dele) o serviço seria gravado apontando para o AppImage, e com
# ELECTRON_RUN_AS_NODE, como se o Node deste pacote fosse o Electron.
unset APPIMAGE APPDIR ELECTRON_RUN_AS_NODE

# A pasta privada é a do serviço instalado nesta conta (o deste pacote, ou o do app, quando a
# máquina já tem o app): o `ssh` roda este comando sem as variáveis da sessão de quem instalou, e o
# `pipe` tem de achar o mesmo socket em que o servidor atende. Quem dá VERBO_PRIVATE_DIR, manda.
unit=$HOME/.config/systemd/user/verbo-ade.service
if [ -z "${VERBO_PRIVATE_DIR:-}" ] && [ -r "$unit" ]; then
  private=$(sed -n 's/^Environment="VERBO_PRIVATE_DIR=\(.*\)"$/\1/p' "$unit" | sed 's/\\\(.\)/\1/g' | head -n 1)
  if [ -n "$private" ]; then
    VERBO_PRIVATE_DIR=$private
    export VERBO_PRIVATE_DIR
  fi
fi

VERBO_HEADLESS=1
export VERBO_HEADLESS

# Rodando da versão para onde o `current` aponta (o pacote instalado), o servidor sabe onde ele está:
# o serviço do systemd passa a subi-lo pelo `current` (trocar o atalho e reiniciar troca a versão), e
# a interface pode pedir que ele ponha outra versão ao lado. Um pacote rodado de outra pasta, não.
current=$HOME/.local/share/verbo-ade-server/current
if [ -d "$current" ] && [ "$(CDPATH='' cd -- "$current" && pwd -P)" = "$here" ]; then
  VERBO_SERVER_HOME=$current
  export VERBO_SERVER_HOME
else
  unset VERBO_SERVER_HOME
fi
exec "$here/bin/node" "$here/out/main/server.js" "$@"
