# O servidor do Verbo

Os agentes, as salas, os chats e as contas moram num **servidor** separado da interface: um processo de Node puro (sem Electron), que sobe com o sistema e continua rodando quando a janela fecha. A interface (o app Electron) é só um cliente: ela fala com o servidor desta máquina ou com um remoto (uma VM, outra máquina da rede privada).

```
[sistema] ──boot──▶ servidor (out/main/server.js)
                      ├─ módulos: agents, rooms, chats, connections, settings, host, devices
                      ├─ os turnos rodam aqui (e seguem sem a interface)
                      ├─ socket local: private/server.sock (0600) · pipe no Windows
                      ├─ rede (opcional): ws(s)://host:porta, só com token de máquina pareada
                      └─ trabalhos de fundo (JOBS em src/server/index.ts): onde as rotinas vão entrar
[interface] ─ preload ─ main ──WebSocket──▶ servidor ativo
                      └─ o main atende só a janela, as versões e a lista de servidores
```

## O protocolo

O mesmo nos dois caminhos (socket local e rede), em JSON sobre WebSocket (`src/shared/schemas/wire.schema.ts`):

1. O cliente se apresenta: `hello` (com o `token`, se vem pela rede) ou `pair` (com um código de pareamento e o nome da máquina).
2. O servidor responde `welcome` (ou `paired`, com o token novo) dizendo quem ele é: id, nome, versão e a impressão do código (`build`). Ou `refused`, com o motivo (`unauthorized`, `protocol-mismatch`, `invalid-code`…).
3. Daí em diante, `call` (`id`, `canal`, `entrada`) → `reply` (`id`, `Result`). Cada chamada passa pelo `dispatch` do contrato no servidor (e no main, que confere a entrada e a saída também).
4. `event` (nome, dados) é o caminho do servidor avisar os clientes por conta própria (`TransportProvider.broadcast`). Por enquanto nenhuma tela escuta: a interface continua relendo o que precisa.

A versão do protocolo (`PROTOCOL`) sobe quando uma ponta deixa de entender a outra: aí a conexão é recusada em vez de quebrar no meio.

## Como o servidor sobe

- **Com o app instalado:** na primeira vez que a interface abre e não acha o servidor, ela roda `server.js install`, que instala o serviço do sistema e já o sobe:
  - Linux: `~/.config/systemd/user/verbo-ade.service` (`Restart=always`), e `loginctl enable-linger` para subir no boot, antes do login. Sem permissão para o linger, ele sobe no login.
  - macOS: o LaunchAgent `~/Library/LaunchAgents/com.jpdovale.verbo.server.plist` (sobe no login, `KeepAlive`).
  - Windows: a tarefa agendada `Verbo ADE Server` (sobe no logon). Ela não reinicia o servidor quando ele sai: a interface o sobe de novo quando precisa.
- **O executável:** o próprio binário do app em modo Node (`ELECTRON_RUN_AS_NODE=1`), então não é preciso ter Node instalado. No AppImage o caminho do script muda a cada montagem, e o serviço acha o script a partir do binário montado (esse caminho ainda não foi testado num AppImage de verdade).
- **Em desenvolvimento** (`pnpm dev`) nenhum serviço é instalado: a interface sobe o servidor solto (ele também continua depois que a janela fecha).
- **Atualização:** a interface compara o `build` do servidor com o do código que ela trouxe. Diferente (o app foi atualizado), ela pede `host:restart`, que só reinicia sem turno rodando ou esperando a pessoa. O serviço do sistema sobe o servidor de novo, já com o código novo.
- Se o servidor cai, a interface tenta voltar sozinha; depois de algumas tentativas sem ele, ela o sobe solto.

## Linha de comando

```bash
node out/main/server.js serve              # roda o servidor (o padrão)
node out/main/server.js install            # instala o serviço do sistema e sobe
node out/main/server.js uninstall          # tira o serviço
node out/main/server.js pair               # mostra um código de pareamento (10 minutos, uso único)
node out/main/server.js network 100.64.0.5 7420                          # liga o acesso pela rede
node out/main/server.js network 0.0.0.0 7420 --tls cert.pem chave.pem    # com TLS
node out/main/server.js network off                                      # desliga
```

O `network` só grava o `server.json`: reinicie o serviço depois (`systemctl --user restart verbo-ade`). Pela interface, o acesso pela rede é aplicado na hora (`host:network`).

Variáveis: `VERBO_PRIVATE_DIR` (a pasta privada) e `VERBO_CONFIG_DIR` (no lugar de `~/.verbo-ade`).

## Servidor numa VM (sem interface)

1. Na sua máquina: `pnpm build`. Copie para a VM o `out/`, o `package.json` e o `pnpm-lock.yaml`.
2. Na VM (Node 24): `pnpm install --prod --ignore-scripts` e `node out/main/server.js install`.
3. Ligue a rede no endereço da rede privada (Tailscale, WireGuard…): `node out/main/server.js network <ip-privado> 7420` e reinicie o serviço.
4. `node out/main/server.js pair` mostra um código. Na interface, em Configurações, adicione o servidor com o endereço `ws://<ip-privado>:7420` e o código.

O código do repositório (as pastas de trabalho das contas e dos agentes) precisa estar na VM: os agentes rodam lá.

## Segurança

- **Socket local:** só o dono da máquina abre (0600), e ninguém precisa de token nele.
- **Rede:** desligada por padrão. Ligada, toda conexão precisa do token de uma máquina pareada, conferido a cada chamada: revogar uma máquina corta o acesso dela na hora. O código de pareamento é curto, de uso único e vale 10 minutos.
- **Cifra do tráfego:** sem TLS, o servidor conta com a rede privada para cifrar (uma VPN em malha, como Tailscale ou WireGuard). Exposto fora dela, ligue o TLS (`--tls`) ou ponha um proxy com TLS na frente.
- **Cofre:** os segredos ficam selados com AES-256-GCM numa chave do disco (0600), não no chaveiro do sistema: o servidor precisa deles no boot, antes de qualquer login, e numa VM sem chaveiro. Quem lê a pasta privada lê os segredos, como acontece com os CLIs que guardam credenciais em arquivo.
- **Interface:** os tokens desta máquina nos servidores remotos ficam no chaveiro do sistema (safeStorage).

## O que ainda depende da máquina do servidor

- As pastas de trabalho (`cwd` das contas e dos agentes) e as imagens que um agente mostra são da máquina do servidor.
- O login por assinatura de uma conta roda o CLI no servidor. Com um servidor remoto, o fluxo que pede para colar um código funciona; o que espera um retorno em `localhost` (o login do Codex) não.

## Rotinas

Ainda não existem. O lugar delas está pronto: `JOBS` em `src/server/index.ts` recebe trabalhos de fundo (`Job`, em `src/shared/kernel/job.ts`) que começam quando o servidor sobe (no boot, sem interface) e param quando ele sai.
