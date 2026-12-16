#!/bin/sh
# Instala o servidor do Verbo ADE sem interface (headless) para o usuário que roda este script:
#
#   1. copia este pacote para ~/.local/share/verbo-ade-server/<versão>;
#   2. aponta ~/.local/share/verbo-ade-server/current para ela;
#   3. instala o serviço do systemd do usuário (verbo-ade.service, com linger) e sobe o servidor.
#
# Numa máquina que já tem o app do Verbo ADE (com o servidor dele como serviço), só os passos 1 e 2
# acontecem: fica instalado o comando que a interface de outro computador chama pelo ssh, e o
# servidor em uso continua o do app.
#
# Não roda como root nem mexe fora da pasta do usuário. Rodar de novo (a mesma versão ou uma nova)
# troca a versão e reinicia o serviço; os dados (~/.config/Verbo ADE/private e ~/.verbo-ade) ficam.
set -eu

here=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
root=$HOME/.local/share/verbo-ade-server
unit=$HOME/.config/systemd/user/verbo-ade.service

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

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

[ "$app" = yes ] || command -v systemctl >/dev/null 2>&1 ||
  fail "Sem systemctl: este instalador usa o systemd do usuário. Nada foi mudado."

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
