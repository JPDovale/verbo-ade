#!/bin/sh
# Instala o servidor do Verbo ADE sem interface (headless) para o usuário que roda este script:
#
#   1. copia este pacote para ~/.local/share/verbo-ade-server/<versão>;
#   2. aponta ~/.local/share/verbo-ade-server/current para ela;
#   3. instala o serviço do systemd do usuário (verbo-ade.service, com linger), que sobe o servidor
#      pelo `current` (e não pela pasta da versão), e sobe o servidor.
#
# Depois do passo 2, as versões antigas saem: ficam esta e a de antes (a que o `current` apontava).
# Sem saber qual é a de antes (o `current` não existe, aponta para uma pasta que sumiu, que não é
# uma versão inteira, ou para esta mesma), nenhuma é apagada: a versão em uso nunca some.
#
#   install.sh --stage   só os passos 1 e 2 e a limpeza: o serviço fica como está e nada é
#                        reiniciado. É o que o servidor roda para pôr no lugar a versão que a
#                        interface pediu (o reinício vem depois, pela interface, quando não houver
#                        turno rodando). Rodar de novo com a mesma versão não falha.
#
# Numa máquina que já tem o app do Verbo ADE (com o servidor dele como serviço), só os passos 1 e 2
# acontecem: fica instalado o comando que a interface de outro computador chama pelo ssh, e o
# servidor em uso continua o do app. Com --stage, numa máquina assim, nada muda (e sai com erro).
#
# Não roda como root nem mexe fora da pasta do usuário. Rodar de novo (a mesma versão ou uma nova)
# troca a versão e reinicia o serviço; os dados (~/.config/Verbo ADE/private e ~/.verbo-ade) ficam.
set -eu

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

mode=install
case ${1:-} in
  '') ;;
  --stage) mode=stage ;;
  *) fail "Uso: install.sh [--stage]. Nada foi mudado." ;;
esac

# O servidor roda este script só com VERBO_SERVER_HOME (o `current` dele) no ambiente: a pasta das
# versões é a de cima dele, e a pasta do usuário, a de cima dela.
: "${PATH:=/usr/local/bin:/usr/bin:/bin}"
export PATH
if [ -n "${VERBO_SERVER_HOME:-}" ]; then
  root=$(dirname -- "$VERBO_SERVER_HOME")
  : "${HOME:=${root%/.local/share/verbo-ade-server}}"
else
  root=$HOME/.local/share/verbo-ade-server
fi

here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
unit=$HOME/.config/systemd/user/verbo-ade.service

[ "$(id -u)" -ne 0 ] ||
  fail "Não rode este instalador como root: o servidor e os agentes rodariam como root. Rode com o usuário que vai usar a máquina. Nada foi mudado."
user=$(id -un)

[ "$(uname -s)" = Linux ] || fail "Este pacote é para Linux (aqui: $(uname -s))."
[ "$(uname -m)" = x86_64 ] || fail "Este pacote é para x86_64 (aqui: $(uname -m))."
[ -x "$here/bin/node" ] && [ -f "$here/out/main/server.js" ] ||
  fail "Pacote incompleto em $here: rode o install.sh de dentro da pasta extraída."

# A versão vira o nome de uma pasta que este script troca e apaga: só o que uma versão tem.
version=$(sed -n 's/^ *"version": *"\([^"]*\)".*$/\1/p' "$here/package.json" | head -n 1)
case $version in
  '' | . | .. | *[!0-9A-Za-z.+-]*)
    fail "A versão em $here/package.json não vale (\"$version\"). Nada foi mudado."
    ;;
esac

target=$root/$version
current=$root/current
fresh=$root/.$version.new
stale=$root/.$version.old
link=$root/.current.new

if [ -e "$current" ] && [ ! -L "$current" ]; then
  fail "$current existe e não é um atalho: tire-o de lá e rode de novo. Nada foi mudado."
fi

# O app do Verbo ADE instala um serviço com o mesmo nome, para o servidor dele, nas mesmas pastas.
# Nesta máquina o servidor já existe: o serviço fica como está.
app=no
if [ -f "$unit" ] && ! grep -q "/verbo-ade-server/" "$unit"; then
  app=yes
fi

if [ "$mode" = stage ] && [ "$app" = yes ]; then
  fail "Esta máquina tem o servidor do app do Verbo ADE como serviço ($unit): ele segue o app, e não a interface. Nada foi mudado."
fi

[ "$mode" = stage ] || [ "$app" = yes ] || command -v systemctl >/dev/null 2>&1 ||
  fail "Sem systemctl: este instalador usa o systemd do usuário. Nada foi mudado."

# Se a pasta (um nome dentro da pasta das versões) é uma versão inteira: o Node e o servidor.
whole() {
  case $1 in
    '' | . | .. | */* | *[!0-9A-Za-z.+-]*) return 1 ;;
  esac
  [ -x "$root/$1/bin/node" ] && [ -f "$root/$1/out/main/server.js" ]
}

# A versão em uso: para onde o `current` aponta, se é uma versão inteira; senão, nenhuma.
previous=
if [ -L "$current" ]; then
  previous=$(readlink -- "$current")
  whole "$previous" || previous=
fi

mkdir -p "$root"
rm -rf "$fresh" "$stale" "$link"
if [ "$here" != "$target" ]; then
  # A cópia entra inteira ou não entra: primeiro ao lado, depois no lugar, por rename. Uma versão
  # já instalada (e talvez rodando) sai de lado do mesmo jeito, e só é apagada no fim.
  cp -RPp "$here" "$fresh"
  if [ -e "$target" ] || [ -L "$target" ]; then
    mv "$target" "$stale"
  fi
  if ! mv "$fresh" "$target"; then
    [ ! -e "$stale" ] || mv "$stale" "$target"
    fail "A versão $version não pôde ser posta em $target."
  fi
fi
# O atalho troca de uma vez (rename): quem chama o comando nunca o acha pela metade.
ln -s "$version" "$link"
mv -T "$link" "$current"

# Ficam esta versão e a de antes; as outras pastas de versão saem. Sem a de antes (ou com ela sendo
# esta mesma, posta de novo: a que roda pode ser outra), nenhuma sai.
if [ -n "$previous" ] && [ "$previous" != "$version" ]; then
  for old in "$root"/*; do
    name=${old##*/}
    [ "$name" != "$version" ] && [ "$name" != "$previous" ] || continue
    case $name in
      [0-9]*) ;;
      *) continue ;;
    esac
    case $name in
      *[!0-9A-Za-z.+-]*) continue ;;
    esac
    [ -d "$old" ] && [ ! -L "$old" ] || continue
    rm -rf "$old"
  done
fi

if [ "$mode" = stage ]; then
  rm -rf "$stale"
  printf '%s\n' \
    "A versão $version está em $target, e o current aponta para ela." \
    "O serviço não foi mudado nem reiniciado: o servidor passa a ela quando reiniciar."
  exit 0
fi

launcher=$current/bin/verbo-ade-server
shown="~/.local/share/verbo-ade-server/current/bin/verbo-ade-server"

# Se o servidor desta conta atende no socket local, pelo mesmo caminho que o ssh usa.
answering() {
  "$launcher" pipe </dev/null >/dev/null 2>&1
}

# Se o servidor sobe com a máquina (linger) ou só enquanto há uma sessão do usuário.
lingering() {
  loginctl show-user "$user" --property=Linger 2>/dev/null | grep -q '^Linger=yes$'
}

boot_note() {
  if lingering; then
    printf '%s\n' "O servidor sobe com a máquina, antes do login (o linger está ligado)."
  else
    printf '%s\n' \
      "O linger NÃO está ligado: o servidor só sobe quando você entra na máquina e para quando a" \
      "última sessão sai. Para ele subir com a máquina e seguir rodando sem sessão:" \
      "  sudo loginctl enable-linger $user"
  fi
}

how_to_link() {
  printf '%s\n' \
    "" \
    "Para usar esta máquina pela interface do Verbo ADE de outro computador:" \
    "  1. Confira que você entra nela por ssh com chave, sem senha:" \
    "       ssh $user@$(uname -n)" \
    "  2. Na interface: Configurações → Máquinas → adicione esta máquina com esse endereço." \
    "" \
    "A interface chama, pelo ssh: $shown pipe"
}

if [ "$app" = yes ]; then
  rm -rf "$stale"
  printf '%s\n' \
    "" \
    "Esta máquina já tem o Verbo ADE (o app), com o servidor dele como serviço do usuário:" \
    "  $unit" \
    "O serviço NÃO foi mudado: o servidor em uso continua o do app, com tudo o que ele tem." \
    "Foi instalado só o comando que a interface de outro computador chama pelo ssh, em $target." \
    ""
  if answering; then
    printf '%s\n' "Conferido: o comando alcança o servidor do app."
  else
    printf '%s\n' \
      "O servidor do app não respondeu agora: abra o app nesta máquina (ele sobe o servidor) e" \
      "confira com: systemctl --user status verbo-ade.service" \
      "Se o app não está mais nesta máquina, tire o serviço dele e rode este instalador de novo:" \
      "  systemctl --user disable --now verbo-ade.service && rm \"$unit\""
  fi
  boot_note
  how_to_link
  printf '%s\n' "Para tirar o comando (o app e o servidor dele ficam): rm -rf \"$root\""
  exit 0
fi

# O serviço é gravado de novo pelo comando do pacote, pelo `current`: uma unidade de antes, que
# apontava para a pasta de uma versão, passa a apontar para o `current`.
if ! "$launcher" install; then
  rm -rf "$stale"
  printf '%s\n' \
    "" \
    "O servidor foi copiado para $target, mas o serviço do systemd não pôde ser instalado." \
    "Sem ele, rode o servidor por conta própria (e mantenha-o rodando):" \
    "  $launcher serve" >&2
  exit 1
fi
rm -rf "$stale"

printf '%s\n' \
  "" \
  "Servidor do Verbo ADE $version instalado em $target." \
  "O serviço do usuário está ligado: systemctl --user status verbo-ade.service"
boot_note
how_to_link
printf '%s\n' "Para tirar: \"$launcher\" uninstall && rm -rf \"$root\""
