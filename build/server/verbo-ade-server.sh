#!/bin/sh
# O servidor do Verbo ADE sem interface (headless): roda o server.js deste pacote com o Node que
# veio junto, sem precisar de nada instalado na máquina.
#
#   verbo-ade-server serve       roda o servidor (o padrão; é o que o serviço do sistema chama)
#   verbo-ade-server install     instala o serviço do systemd do usuário e sobe o servidor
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

VERBO_HEADLESS=1
export VERBO_HEADLESS
exec "$here/bin/node" "$here/out/main/server.js" "$@"
