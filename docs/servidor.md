# O servidor do Verbo

Os agentes, as salas, os chats e as contas moram num **servidor** separado da interface: um processo de Node puro (sem Electron), que sobe com o sistema e continua rodando quando a janela fecha. A interface (o app Electron) é só um cliente: do servidor desta máquina e, pelo `ssh`, do servidor de cada máquina remota que a pessoa ligar ([Máquinas remotas](#máquinas-remotas)).

```
[sistema] ──boot──▶ servidor (out/main/server.js)
                      ├─ módulos: agents, rooms, chats, connections, settings, host…
                      ├─ os turnos rodam aqui (e seguem sem a interface)
                      ├─ socket local: private/server.sock (0600) · pipe no Windows
                      └─ trabalhos de fundo (jobs): a retomada dos turnos e, depois, as rotinas
[interface] ─ preload ─ main ──WebSocket (socket local)──▶ servidor
                      └─ o main atende só a janela, as versões, o navegador e as atualizações
```

## O protocolo

JSON sobre WebSocket, no socket local (`src/shared/schemas/wire.schema.ts`):

1. O cliente se apresenta: `hello`, com a versão do protocolo.
2. O servidor responde `welcome` dizendo quem ele é: id, nome, versão e a impressão do código (`build`). Ou `refused`, com o motivo (`protocol-mismatch`, `hello-timeout`…).
3. Daí em diante, `call` (`id`, `canal`, `entrada`) → `reply` (`id`, `Result`). Cada chamada passa pelo `dispatch` do contrato no servidor (e no main, que confere a entrada e a saída também).
4. `event` (nome, dados) é o caminho do servidor avisar os clientes por conta própria (`TransportProvider.publish`, com o schema de cada evento no contrato do módulo). O processo principal os repassa às janelas, e as telas os assinam pela ponte (`window.verbo.on`) para reler o que mudou, em vez de reler por relógio.

A versão do protocolo (`PROTOCOL`) sobe quando uma ponta deixa de entender a outra: aí a conexão é recusada em vez de quebrar no meio.

## Como o servidor sobe

- **Com o app instalado:** na primeira vez que a interface abre e não acha o servidor, ela roda `server.js install`, que instala o serviço do sistema e já o sobe:
  - Linux: `~/.config/systemd/user/verbo-ade.service` (`Restart=always`, menos o código 73), e `loginctl enable-linger` para subir no boot, antes do login. Sem permissão para o linger, ele sobe no login.
  - macOS: o LaunchAgent `~/Library/LaunchAgents/com.jpdovale.verbo.server.plist` (sobe no login, `KeepAlive`).
  - Windows: a tarefa agendada `Verbo ADE Server` (sobe no logon). Ela não reinicia o servidor quando ele sai: a interface o sobe de novo quando precisa.
- **O executável:** o próprio binário do app em modo Node (`ELECTRON_RUN_AS_NODE=1`), então não é preciso ter Node instalado. No AppImage o caminho do script muda a cada montagem: o serviço chama o AppImage, e o script é achado a partir do binário montado ([atualizacao.md](atualizacao.md#o-servidor-dentro-do-appimage)). Sem serviço, o servidor solto também sobe pelo AppImage, e não pela montagem da interface, que some quando ela fecha.
- **Em desenvolvimento** (`pnpm dev`) nenhum serviço é instalado: a interface sobe o servidor solto (ele também continua depois que a janela fecha).
- **No modo web** (`pnpm dev:web`, a interface num navegador comum) o gateway do servidor de desenvolvimento faz o papel da interface: conecta no servidor da pasta privada do sandbox ou sobe o desta cópia, que ele para ao sair ([desenvolvimento.md](desenvolvimento.md#modo-web-do-renderer)).
- **Atualização:** a interface compara o `build` do servidor com o do código que ela trouxe. Diferente (o app foi atualizado), ela pede `host:restart`, que só reinicia sem turno rodando ou esperando a pessoa, e repete o pedido a cada minuto até ele aceitar. O serviço do sistema sobe o servidor de novo, já com o código novo. Os casos de borda (o AppImage que mudou de lugar, o protocolo que mudou) estão em [atualizacao.md](atualizacao.md#o-servidor-depois-da-atualização).
- Se o servidor cai, a interface tenta voltar sozinha, com esperas de até 1 s entre as tentativas. Enquanto ele está fora, as listas da tela de abertura (os projetos abertos, as pastas do contexto, os contextos, os chats, os agentes, as salas, os sandboxes e as contas) ficam carregando (o esboço, ou o que já mostravam), sem erro, e são relidas quando a conexão volta (`host:restored`). Esse carregamento só vale enquanto ela tenta voltar: com a conexão recusada (outro protocolo, por exemplo), as chamadas falham com a recusa do servidor, e depois de umas 45 s sem ele (48 tentativas) a conexão desiste de esperar: as chamadas falham com `server-unreachable`, as listas são relidas (`host:unreachable`) e mostram o erro. Ela continua tentando: o servidor que voltar depois é achado, e as listas se releem com o `host:restored`. Com o serviço do sistema, que o sobe de novo em segundos, ela espera umas 20 s antes de reinstalar o serviço; sem serviço (em desenvolvimento), depois de três tentativas ela o sobe solto. O servidor que acha o lock com outro dono sai com o código 73, que o serviço não repete ([atualizacao.md](atualizacao.md#o-servidor-dentro-do-appimage)).

## Servidor sem interface (headless)

O mesmo servidor roda numa máquina sem o app (um servidor Linux, uma VM): sem janela, sem Electron e sem display, com o Node comum. Quem o usa é a interface de outro computador, pelo `ssh` ([Máquinas remotas](#máquinas-remotas)). O modo liga com `VERBO_HEADLESS=1`, que o comando do pacote já põe no ambiente.

O login de uma conta do Codex por assinatura pedido por uma interface de outra máquina é por dispositivo: o navegador da pessoa não alcança o `localhost` da máquina remota, onde o `codex login` esperaria a volta. Vale para o servidor sem interface (sempre) e para a máquina remota com o app em foco: o processo principal põe `remote: true` na entrada de `connections:login` quando a chamada vai a uma máquina em foco que não é esta. O servidor roda `codex login --device-auth` e devolve, em `connections:login`, o link da página (`needsCode: false`) e o código de uso único (`userCode`) que o CLI mostrou; a interface abre o link no navegador, mostra o código na janela de conexão e fecha quando o CLI termina (fechar antes cancela e encerra o CLI). Se o CLI não mostrar o código em 30 segundos, ele é encerrado e o login falha; se ninguém digitar o código no prazo do CLI (15 minutos), o login falha com o motivo dele. Na máquina com o app usada por ela mesma, o login fica como antes (`codex login`, que volta sozinho pelo `localhost`), e o do Claude Code não muda em nenhum caso. Entre versões: uma interface nova chamando um servidor antigo (uma remota esperando o reinício, ainda com o código de antes) tem o `remote` recusado com `invalid-input`, o login falha e a pessoa tenta de novo depois do reinício; uma interface antiga chamando um servidor novo não manda `remote`, e o servidor com o app usa o `codex login`, como antes. Não há nova tentativa sem o campo.

### O pacote

`pnpm package:server` (o `pnpm build` e depois `build/server/pack.mjs`) gera `dist/verbo-ade-server-<versão>-linux-x64.tar.gz` e, ao lado, o `.sha256` dele, só no Linux x64 com glibc. Cada release leva os dois ([atualizacao.md](atualizacao.md#publicar-uma-versão)).

```
verbo-ade-server/
  bin/node               o Node que gerou o pacote (o do .node-version): nada precisa estar instalado na máquina
  bin/verbo-ade-server   o comando: acerta o ambiente (VERBO_HEADLESS=1 e, rodando da versão do current,
                         VERBO_SERVER_HOME) e roda o server.js com esse Node
  out/main/server.js     o servidor e os chunks dele (a janela, o preload e o renderer não vão)
  resources/bin/posix/   o launcher `docker` dos sandboxes
  node_modules/          só o que o servidor importa em runtime, no desenho do pnpm
  package.json           o nome, a versão (é dele que o servidor lê a versão) e `releases`, de onde ele
                         baixa as versões novas
  install.sh             instala para o usuário que o roda
```

- **O que entra em `node_modules`** sai do próprio build: os pacotes que o `server.js` e os chunks importam (hoje `ws`, `zod`, `yaml`, `node-pty` e os SDKs do Claude Code e do Codex) e tudo o que o pnpm ligou para cada um, com os binários nativos do linux-x64. Um pacote de outro sistema ou de outra libc (o Claude Code para musl) fica de fora, e do `node-pty` só vão o JavaScript e o addon compilado.
- **O `node-pty`** vai como está no `node_modules` do projeto. O `electron-builder install-app-deps` o compila para o Electron, mas o addon é N-API e carrega no Node comum; o script confere isso a cada pacote, abrindo um terminal com o Node que vai dentro.
- **Antes de fechar o pacote**, o script também roda o `pipe` dele numa pasta vazia: o servidor inteiro tem de carregar (todos os imports), não escrever nada no stdout e sair com o código de "parado" (69).
- **O Node** que vai dentro é o que roda o script, e o script só aceita o do `.node-version` (o mesmo do CI): com outro, ele para e diz qual falta.
- **Tamanho:** perto de 410 MB comprimido (390 MiB) e 1 GB extraído. Quase tudo são binários: o do Claude Code (384 MiB), os do Codex (306 MiB, mais 66 MiB e 39 MiB de dois auxiliares dele) e o Node (116 MiB).
- **Conferência:** ao lado do pacote sai `verbo-ade-server-<versão>-linux-x64.tar.gz.sha256`, no formato do `sha256sum`.
- **De onde vêm as versões novas:** o `package.json` do pacote leva `releases`, a URL base das releases do repositório que publica o app, tirada do `publish` do `electron-builder.yml` (`https://github.com/<dono>/<repo>/releases/download`). É dela que o servidor instalado baixa a versão que a interface pede ([A versão do servidor de lá](#a-versão-do-servidor-de-lá)). `VERBO_RELEASES_URL` troca a URL no empacotamento, só para reproduzir com um servidor HTTP local ([atualizacao.md](atualizacao.md#o-servidor-sem-interface-acompanha-a-interface)).
- **glibc:** o pacote da release sai do Ubuntu 22.04, como o AppImage: o `node-pty` compilado lá pede a glibc dele (2.35) ou mais nova.

### Instalar

Na máquina remota, com o usuário que vai rodar os agentes (sem root):

```bash
sha256sum -c verbo-ade-server-<versão>-linux-x64.tar.gz.sha256   # com os dois arquivos na mesma pasta
tar -xzf verbo-ade-server-<versão>-linux-x64.tar.gz
./verbo-ade-server/install.sh
```

O `.sha256` vem da mesma release que o pacote: ele pega um download corrompido ou trocado no caminho, não uma release adulterada.

O `install.sh`:

1. copia o pacote para `~/.local/share/verbo-ade-server/<versão>`: primeiro ao lado, depois no lugar, por rename (uma versão já instalada, e talvez rodando, sai de lado do mesmo jeito e só é apagada no fim);
2. aponta `~/.local/share/verbo-ade-server/current` para ela, de uma vez (um atalho novo, renomeado por cima do antigo);
3. apaga as versões antigas: ficam esta e a de antes (a que o `current` apontava). Com o `current` ausente, quebrado (o alvo não existe), apontando para uma pasta que não é uma versão inteira (sem o Node ou o `server.js`) ou para esta mesma versão, nenhuma sai: a versão em uso nunca some;
4. roda `current/bin/verbo-ade-server install`, que grava a unidade `~/.config/systemd/user/verbo-ade.service`, tenta ligar o linger e sobe o servidor;
5. diz se o servidor sobe com a máquina e como ligá-la na interface (Configurações → Máquinas).

A unidade sobe o servidor pelo `current`: o `ExecStart` é `~/.local/share/verbo-ade-server/current/bin/node …/current/out/main/server.js serve`, e o ambiente leva `VERBO_HEADLESS=1`, `VERBO_SERVER_HOME` (o `current`) e as duas pastas. Trocar o `current` e reiniciar basta para subir outra versão, sem regravar a unidade. Quem diz ao servidor onde ele está é o comando do pacote: rodando da versão para onde o `current` aponta, ele põe `VERBO_SERVER_HOME`; um pacote rodado de outra pasta, não, e a unidade dele aponta para a pasta dele. Uma unidade de antes, que apontava para a pasta de uma versão, é regravada pelo `install.sh` novo (o passo 4). O caminho `~/.local/share/verbo-ade-server/current/bin/verbo-ade-server` é fixo: é o que a interface chama pelo `ssh`.

`install.sh --stage` faz só os passos 1, 2 e 3: o serviço fica como está e nada é reiniciado. É o que o servidor roda para pôr no lugar a versão que a interface pediu ([A versão do servidor de lá](#a-versão-do-servidor-de-lá)); rodar de novo com a mesma versão não falha. O servidor o roda só com `VERBO_SERVER_HOME` no ambiente: a pasta das versões é a de cima dele.

Ele não muda nada e sai com erro: rodado como root (o servidor e os agentes rodariam como root), numa máquina que não é Linux x86_64, sem `systemctl` (fora do `--stage`), com um `package.json` cuja versão não é uma versão (ela vira o nome de uma pasta que o script troca e apaga), quando `current` existe e não é um atalho, ou, com `--stage`, numa máquina com o serviço do app ([Numa máquina que já tem o app](#numa-máquina-que-já-tem-o-app)).

- **O linger.** O serviço é do usuário (`systemd --user`). Sem o linger, o gerente de serviços do usuário só roda enquanto há uma sessão dele na máquina: o servidor sobe no login e para quando a última sessão sai. O `install` tenta ligá-lo (`loginctl enable-linger`); quando o sistema não deixa, o instalador diz no fim que o servidor só sobe no login e mostra o comando que liga (`sudo loginctl enable-linger <usuário>`).
- **Atualizar:** o servidor sem interface fica na versão da interface que se conecta a ele: é ela que pede a versão dela, e ele nunca se atualiza sozinho ([A versão do servidor de lá](#a-versão-do-servidor-de-lá)). À mão, extraia o pacote novo e rode o `install.sh` dele: ele troca o `current`, apaga as versões antigas (fica a de antes), regrava a unidade e reinicia o serviço. O primeiro salto a partir de um servidor 0.0.7 é à mão: ele não tem a operação que a interface pede, e a unidade dele aponta para a pasta da versão.
- **Tirar:** `~/.local/share/verbo-ade-server/current/bin/verbo-ade-server uninstall` e depois `rm -rf ~/.local/share/verbo-ade-server`. Os dados ficam.
- **As pastas** são as mesmas do app: a privada em `~/.config/Verbo ADE/private` (ou em `XDG_CONFIG_HOME`) e a de configuração em `~/.verbo-ade`. Quando não existem, o servidor as cria só para o dono (0700), com as de cima que faltarem; uma pasta que já existe fica com as permissões que tem.

### Numa máquina que já tem o app

Uma máquina com o app do Verbo ADE instalado também pode ser usada como remota. O servidor dela é o do app (o serviço `verbo-ade.service` que o app instalou); o que falta é só o comando que a interface de outro computador chama pelo `ssh`. Rode o mesmo `install.sh` nela: ao achar a unidade do app, ele faz só os passos 1 e 2, **não mexe no serviço**, confere se o comando alcança o servidor e diz que o servidor em uso continua o do app, com tudo o que ele tem (a transcrição também).

O `pipe` do pacote chega ao socket do servidor do app porque os dois calculam a mesma pasta privada (`~/.config/Verbo ADE/private`), e o comando ainda a lê da unidade instalada quando ela é outra ([o comando `pipe`](#o-comando-pipe)). Como o `pipe` só repassa bytes, a versão do pacote não precisa ser a do app. Para tirar o comando, `rm -rf ~/.local/share/verbo-ade-server`: o app e o servidor dele ficam.

O caminho contrário também se resolve: o servidor sem interface tem outra impressão de código (o `build` dele termina em `-headless`). Um app instalado depois na mesma máquina vê um build que não é o dele, pede o reinício e, como o servidor volta igual, instala o serviço de novo com o caminho dele ([atualizacao.md](atualizacao.md#o-servidor-depois-da-atualização)): a máquina passa a rodar o servidor do app, em vez de o app adotar um servidor sem transcrição.

### O que não existe nele

- **Transcrição de voz.** O módulo `transcription` não é montado: as chamadas `transcription:*` voltam `unknown-channel`, e o modelo de fala e o addon nativo dele (`sherpa-onnx-node`, que nem vai no pacote) nunca são carregados. A interface manda a transcrição sempre ao servidor local dela.
- **Outros sistemas.** O pacote e o instalador são só para Linux x64.

O resto é igual: as contas, os agentes, os chats, os sandboxes e os terminais moram na máquina do servidor.

### O comando `pipe`

`verbo-ade-server pipe` (ou `node out/main/server.js pipe`) liga a entrada e a saída do processo ao socket local do servidor desta máquina, byte a byte, sem olhar para eles: é o que o `ssh` da interface roda aqui, e o WebSocket do protocolo anda por esse stdio.

- Não toma o lock, não monta módulo nenhum e não abre o cofre.
- No stdout só vão os bytes do servidor; qualquer aviso vai no stderr.
- Sai com 0 quando um dos lados fecha. Depois do fim da entrada, o servidor tem 2 segundos para fechar o lado dele.
- Sem ninguém atendendo no socket (o servidor está instalado, mas parado), escreve uma linha no stderr e sai com 69. Sem o pacote na máquina, quem responde é o shell dela, com 127.
- Antes de ligar, confere que o que está no caminho é um socket do próprio usuário (no Windows, com pipe nomeado, não há dono a conferir). De outro dono, um arquivo comum ou um atalho: uma linha no stderr, nada no stdout, e sai com 77. O socket mora na pasta privada, mas com um caminho de mais de 100 caracteres ele cai na pasta temporária, onde outro usuário da máquina poderia pôr o dele antes.

O socket é calculado como no `serve`, das mesmas variáveis, e o `ssh` roda o comando sem as da sessão de quem instalou. Por isso o comando do pacote (`bin/verbo-ade-server`), quando `VERBO_PRIVATE_DIR` não vem no ambiente, usa a pasta privada que está na unidade instalada (`~/.config/systemd/user/verbo-ade.service`, a do pacote ou a do app): o `pipe` acha o socket do serviço mesmo que ele tenha sido instalado com `XDG_CONFIG_HOME` trocado. O que ainda pode desencontrar é a pasta temporária, quando o caminho passa de 100 caracteres e o `TMPDIR` do serviço não é o da sessão do `ssh`. E, como no `scp` e no `rsync`, um arquivo do shell da conta que escreve no stdout em sessão não interativa estraga a conversa.

O comando também tira `APPIMAGE`, `APPDIR` e `ELECTRON_RUN_AS_NODE` do ambiente antes de rodar: herdados de um terminal aberto pelo app, eles fariam o `install` gravar o serviço apontando para o AppImage.

## Máquinas remotas

Uma máquina remota é outro computador com o servidor do Verbo rodando, usado pela interface instalada no computador da pessoa: um servidor sem interface ou uma máquina que tem o app ([Numa máquina que já tem o app](#numa-máquina-que-já-tem-o-app)).

```
[interface] renderer ─ preload ─ main ──(socket local)──────────────────────────▶ servidor local
                                   └──(ssh <máquina> "…/verbo-ade-server pipe")──▶ servidor remoto
```

- **O transporte é o `ssh`.** O servidor remoto continua atendendo só no socket local dele. O processo principal roda o `ssh` do sistema até a máquina, com um comando fixo (o `pipe` acima), e fala o mesmo protocolo (`hello`, `welcome`, `call`, `reply`, `event`) pelo stdio dele.
- **A lista mora no servidor local:** o `remotes.yaml` da pasta privada, com o id, o nome que a pessoa deu, a máquina, o usuário e a porta de cada uma (`src/shared/schemas/remote.schema.ts`). `remotes:add` tira o id do nome (kebab-case, sem acento), nunca `local` nem o de outra máquina (`-2`, `-3`…), e recusa com `already-linked` um endereço (máquina, usuário e porta) que já está na lista; `remotes:remove` de um id que não está nela é `not-found`. Cada mudança avisa os clientes (`remotes:changed`), e o processo principal relê a lista e abre ou fecha as conexões.
- **Uma máquina em foco.** A interface conversa com uma máquina por vez, a do contexto escolhido (`remotes:focus`): as chamadas dos contratos vão para ela (o login de uma conta numa remota vai com `remote`: [Servidor sem interface](#servidor-sem-interface-headless)). São sempre do servidor local: `transcription:*`; a aparência e o que é da interface (`appearance`, `theme`, `font`, `language`, `glass`, `backdrop`, `wallpaper`, `pickWallpaper`, `composer` e `remember`, de `settings`); e `remotes:list`, `remotes:add` e `remotes:remove`. Só os eventos da máquina em foco chegam às janelas, mais os de transcrição e de máquinas do servidor local. O interruptor de cada gatilho nas Automações é o da máquina em foco: ligar ou desligar ali mexe no estado dela ([automacoes.md](automacoes.md#ligado-por-pessoa-e-por-máquina)).
- **Quem atende o quê.** No servidor: `remotes:list`, `remotes:add`, `remotes:remove`, `projects:browse` e, no sem interface, `host:upgrade`. No processo principal: `remotes:overview`, `remotes:probe`, `remotes:trust`, `remotes:focus`, `remotes:reconnect`, `remotes:align`, `remotes:projects` e `remotes:marks`.
- **Escolher a pasta de um projeto.** O diálogo de pasta do sistema não enxerga outra máquina: `projects:browse` devolve as pastas de dentro de uma pasta da máquina do servidor (sem caminho, a pasta pessoal do usuário de lá): o caminho normalizado, a pasta de cima (`null` na raiz) e só as pastas, sem as ocultas, em ordem alfabética, cada uma dizendo se tem um `.git`. A leitura é assíncrona e para em 500 pastas: aí vêm as que o disco deu primeiro, e `truncated` diz que a pasta tem mais do que as devolvidas. Um atalho para uma pasta aparece como pasta; o que não se lê é pulado. Uma pasta que não existe é `not-found`, um arquivo é `not-a-folder`, e o que o sistema não deixa ler é `io-failed`.
- **Como a conexão está** (`remoteStateSchema`): `connected`, `connecting`, `offline` (a máquina não respondeu), `untrusted` (a chave dela não é conhecida, ou mudou), `unauthorized` (o `ssh` não aceitou nenhuma chave da pessoa), `missing` (o comando do servidor não está instalado lá), `stopped` (instalado, mas parado) e `incompatible`, que é só o protocolo: o servidor de lá e a interface não falam nenhuma versão em comum. Qualquer outra recusa aparece como fora do ar, com o motivo.
- **A máquina em foco fora do ar.** A interface não abre nela sozinha: ela diz que a máquina está fora do ar e oferece reconectar ou voltar para esta máquina.
- **As marcas nas abas.** A aba de cada contexto mostra o que espera a pessoa nele (uma aprovação, depois uma pergunta, depois um chat terminado e não visto; trabalhando e visto não marcam), em todas as máquinas conectadas, e o rótulo de cada máquina fora de foco mostra, ao lado do ponto da conexão, o mais urgente entre os contextos dela, num lugar reservado: o rótulo tem a mesma largura com ou sem o sinal (e o da máquina em foco, sempre sem ele, também). Quem apura é o processo principal (`MarksService`), e a interface só lê `remotes:marks` e relê a cada `remotes:marked` e a cada `remotes:changed`, sem guardar o que foi visto: a marca é sempre a que o servidor da máquina diz.
  - **De onde vêm:** de cada máquina, só com as operações que ela já tem: `chats:list` e `chats:statuses` (o "não visto" só quando a raiz da família termina já vem do servidor), `projects:list`, `sandboxes:list` e, quando um chat que espera a pessoa não é de uma raiz nem de um sandbox dela, `projects:folders` de cada raiz.
  - **De que contexto é cada chat:** a mesma regra dos contextos da máquina em foco (o `ownerOf` do renderer, que é a fonte; o processo principal tem o espelho dela): sem pasta, a Pessoal; a raiz de um projeto aberto; o `primary` de um projeto que é pasta de outro (mesmo sem os sandboxes lidos); a pasta de um sandbox da raiz; uma pasta do `verbo.yaml` da raiz que está nesta máquina, ou a de um sandbox dela. Sem os sandboxes, sem as pastas de alguma raiz ou com um projeto que não se descreveu (o caminho pode ser dele), não se sabe de quem é o chat, e ele não marca.
  - **Quando relê:** a cada `chats:changed` e `sandboxes:changed` da máquina (o processo principal recebe os eventos de todas, mesmo os que não passam às janelas), quando a conexão dela entra (`host:restored`) e, para a máquina conectada que nunca foi lida, quando a interface pede as marcas. Uma leitura por máquina de cada vez: o que chega durante ela pede uma só a mais, depois dela. Cada pergunta tem prazo de 5 s, e uma pergunta sem resposta segura as próximas leituras daquela máquina até responder. As janelas são avisadas só quando as marcas de alguma máquina mudam.
  - **A máquina em foco usa a mesma fonte:** abrir um chat nela o marca como visto lá, o `chats:changed` dela chega ao processo principal, e a marca some; trocar o foco publica `remotes:changed`, e as abas vêm da leitura de agora.
  - **Desconexão e reconexão:** a máquina que deixa de estar conectada é esquecida na hora (as abas dela ficam sem marca), e a que volta é lida de novo quando a conexão entra.
  - **Servidor mais velho:** sem `chats:list` ou `chats:statuses` (ou com uma resposta que não se lê, ou fora do prazo), a máquina fica sem marcas, sem erro; sem `projects:list`, `sandboxes:list` ou `projects:folders`, só os chats que dependiam deles não marcam.
- **A barra de status** mostra um quadro por máquina (a em foco em destaque; com só a local, o mesmo quadro, sem o nome): o ponto da conexão e o nome curto; a CPU, a memória, a GPU mais usada e a memória dela (`GPU`, `VRAM`, só numa máquina com GPU) e o disco mais cheio, cada um com o valor e a barrinha em pé, na cor do estado (75% e 90%); os testes, os sandboxes e os comandos da fila, com o em uso e o limite (sem limite, só o em uso), no tom do limite; e a marca de cada conta conectada. Passar o mouse abre os detalhes: a CPU e a memória, duas linhas por GPU (o uso, com o nome do aparelho embaixo, e a memória dela, com a usada e a total em GB), uma linha por disco com o usado e o total em GB, os limites com quantos esperam, o que anda no projeto escolhido (só na máquina em foco: a fila de testes, a de comandos e os sandboxes no ar, cada um abrindo a janela dele) e as contas, nos estados de Configurações (conferindo, conectada, ou fora, com o motivo; a da hospedagem do código, conectada, com o login). À esquerda, a barra mostra o uso do plano de cada conta: a marca do provedor (numerada, quando há mais de uma conta dele) e as barras da janela de 5 horas e da semanal, na cor do estado; passar o mouse abre os detalhes em cima, a partir da borda esquerda do botão. À direita ficam os quadros das máquinas. Com só a local e sem leitura do uso dela (atrasada, que falhou ou que ainda não chegou), o quadro fica assim mesmo, com o traço no lugar da CPU e da memória (`CPU –`, `RAM –`) e, nos detalhes, o aviso de que não há leitura: o que anda no projeto segue ao alcance. De onde vem cada parte:
  - **O uso** (CPU e memória) é lido a cada amostra do `overview`, um pedido só para todas as máquinas.
  - **A GPU** é lida pelo servidor de cada máquina a cada amostra, no mesmo `machine:usage` (o campo `gpu`, a mais usada primeiro): cada remota mostra a dela. Só GPU NVIDIA, pelo `nvidia-smi`. A primeira leitura decide se a máquina tem GPU e tem até 5 segundos (o driver pode estar frio); as seguintes, 1 segundo, porque seguram a resposta do uso. O `nvidia-smi` que passa do prazo é parado com SIGKILL; o que nem assim fecha (preso no driver) vale como prazo vencido meio segundo depois, e a leitura termina do mesmo jeito. Sem o `nvidia-smi`, sem GPU listada ou com a primeira leitura falhando (o driver fora, o prazo vencido), a máquina fica sem GPU até o servidor reiniciar, e o `nvidia-smi` não roda mais; enquanto a primeira leitura não volta, os outros pedidos respondem sem a GPU. Com GPU, uma leitura que falha só deixa o campo de fora daquela resposta; a GPU nunca faz o `machine:usage` falhar.
  - **O disco** é lido pelo servidor de cada máquina ao subir e de novo a cada 5 minutos (o job `machine`): o sistema de arquivos da pasta privada e, quando está em outro dispositivo, o da raiz de dados dos contêineres. A última leitura vai no campo `disk` do `machine:usage`, o mais cheio primeiro.
  - **Os limites, a ocupação e as contas** são lidos pelo processo principal na própria máquina (em foco ou não), nos eventos dela: `machine:changed` relê os limites, `tests:changed`, `sandboxes:changed` e `commands:changed` a ocupação de cada um (um servidor mais velho, sem `commands:occupancy`, fica sem os comandos no quadro), `connections:changed` e `code-host:changed` (publicados quando uma conta entra, sai ou termina o login) as contas, e a conexão que entra (`host:restored`), tudo. Cada amostra do `overview` relê as partes ainda sem leitura (a que falhou é perguntada de novo nas amostras seguintes, a cada 2 segundos, até falhar 3 vezes seguidas; depois, só a conexão que volta, o evento da parte ou a conferência de 5 em 5 minutos a perguntam, esta uma vez por rodada); a que já tem leitura, ela não relê. Uma parte não é perguntada de novo enquanto a pergunta de antes não respondeu, e a resposta vale quando chega, por mais que demore: uma leitura lenta ou que falha deixa a parte com a última leitura (uma lista de contas que falha não apaga conta nem login), até a próxima que dá certo; a conexão que volta pergunta tudo de novo, e a resposta atrasada da que caiu não conta. O `overview` leva essas leituras (`jobs` e `accounts`) em cada máquina conectada. Um limite que não deu para ler (a leitura falhou, ainda não chegou ou o servidor de lá não tem `machine:limits`) vem sem o número, e o quadro o mostra como desconhecido (`1/–` na barra; nos detalhes, "1 de – em uso", ou "Limite desconhecido" sem contagem), diferente de sem limite.
  - **O login de cada conta** é conferido de novo a cada 5 minutos, pelo processo principal (um `connections:status` por conta e por máquina conectada): um login que expira aparece no quadro em até 5 minutos, e a conta fica com o estado de antes enquanto a conferência roda (e se ela falha; sem estado de antes, a conta fica fora, com o motivo).
  - **Quando não cabem**, os quadros encolhem nesta ordem: sem os nomes, sem os máximos dos limites (`1/2` vira `1`), sem o disco; só então as máquinas fora de foco se juntam num item, que abre a lista delas, cada uma no seu quadro. Com mais de três máquinas, elas se juntam sempre. Os quadros só medem de novo quando uma máquina entra, sai ou muda de nome: a sincronização da versão, a conexão e o foco não mexem no passo. A troca de máquina também não: a barra que nasce de novo já nasce no passo de antes (o ajuste é da casca, que não remonta).
- **A versão do servidor de lá** é a da interface: ela pede a dela ao servidor sem interface de cada remota que se conecta ([abaixo](#a-versão-do-servidor-de-lá)). Um servidor mais velho que a interface mostra o quadro com o que tem: sem o disco, o quadro vem sem o medidor dele; sem a GPU, o quadro vem sem o medidor dela; sem os eventos das contas, elas são lidas quando a conexão entra e conferidas a cada 5 minutos; uma operação que ele não tem deixa aquela parte de fora, sem erro.

### A versão do servidor de lá

O servidor sem interface de uma remota fica na versão da interface que se conecta a ele, mais nova ou mais velha: é ela que dispara (`src/main/modules/remotes/services/align.service.ts`), e ele nunca se atualiza sozinho. Quando uma remota conecta (ou volta, o `host:restored` dela), a interface compara a versão do servidor de lá com a dela:

- **A mesma:** a remota está em dia (`current`), a qualquer momento. Um servidor que caiu depois de instalar a versão nova e antes do reinício volta pelo `current` já nela, e é aceito assim.
- **Outra:** a interface pede `host:upgrade` com a versão dela. O servidor baixa o pacote dessa versão da release (`<releases>/v<versão>/verbo-ade-server-<versão>-linux-x64.tar.gz`, com a URL base do `package.json` dele, nunca da interface), confere o `.sha256`, extrai numa pasta nova (`<pasta privada>/upgrades/<versão>`, apagada no fim, com sucesso ou falha) e roda o `install.sh --stage` do pacote, que põe a versão ao lado e troca o `current`. Com a versão já inteira na pasta das versões (uma volta à de antes), nada é baixado: roda o `install.sh --stage` dela. O `current` só muda se o `install.sh` terminar bem (`src/server/modules/host/services/stage.service.ts`).
- **Pronta:** a interface pede `host:restart`, o mesmo reinício da atualização do app ([atualizacao.md](atualizacao.md#o-servidor-depois-da-atualização)): ele só acontece sem turno rodando ou esperando a pessoa, e o pedido se repete a cada minuto até o servidor aceitar. O systemd sobe o servidor de novo pelo `current`, já na versão nova, e ele retoma os turnos e a fila de testes como em qualquer reinício ([Recuperação dos turnos](#recuperação-dos-turnos)). Uma sincronização só, por servidor: um pedido da mesma versão se junta à que anda, e um de outra versão ainda a caminho (baixando, conferindo ou instalando) é recusado (`upgrade-busy`).
- **A pronta de outra versão:** com uma versão pedida por outra interface já pronta, esperando o reinício (a pessoa atualizou o app no meio do caminho), o servidor devolve essa, com a versão dela: falta só o reinício. A interface mostra a remota em `waiting` e pede o reinício do mesmo jeito; aceito, ela esquece a sincronização da sessão, e a volta da remota, já na versão pronta, pede a dela do zero (sem `install-failed`). A pedida não é instalada por cima da pronta: o `install.sh` só guarda a versão nova e a do `current`, e apagaria a que está rodando.

O andamento chega pelo evento `host:upgrading` (a cada fase, e o download no máximo uma vez por segundo) e aparece na lista de máquinas (`sync` em `remotes:overview`). A fase mostrada nunca volta dentro de um pedido (baixando, conferindo, instalando, pronta, falha; baixando, os bytes também não descem): a resposta do `host:upgrade` que chega depois de um `host:upgrading` mais adiantado, ou um aviso atrasado, não muda nada nem pede o reinício de novo. Um pedido novo (o botão ou a volta da remota) começa do zero.

| Estado        | O que quer dizer                                                                                                                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `current`     | Na versão da interface.                                                                                                                                                                                                              |
| `downloading` | Baixando o pacote, com quanto já veio.                                                                                                                                                                                               |
| `syncing`     | Conferindo ou instalando.                                                                                                                                                                                                            |
| `waiting`     | Instalado, esperando os turnos de lá acabarem para reiniciar. Segue em uso.                                                                                                                                                          |
| `failed`      | Não deu, com o motivo: `not-found`, `download-failed`, `checksum-mismatch`, `install-failed`, `upgrade-busy`, `contested` (abaixo); botão "Tentar de novo". Com `not-found`, `download-failed` ou `checksum-mismatch`, segue em uso. |
| `manual`      | O servidor de lá não tem a operação (um 0.0.7): segue em uso, com o aviso de versão e os comandos do `install.sh`.                                                                                                                   |
| `unavailable` | Não se sincroniza: o servidor de lá é o de um app (`app`, ele segue o app dele) ou a interface é a de desenvolvimento (`development`, que não pede nada). Segue em uso, com o aviso de versão.                                       |

- **Uma remota em `syncing`, `downloading` ou `failed` com `install-failed`, `upgrade-busy`, `contested` ou outro motivo não recebe trabalho:** uma chamada levada a ela falha com `out-of-sync`, e a janela dela dá lugar a um aviso com o estado, "Tentar de novo" e "Voltar para esta máquina". Em `failed` com `not-found`, `download-failed` ou `checksum-mismatch`, o pacote não veio e nada foi instalado: o servidor de lá segue inteiro na versão dele, e a remota segue em uso, com a falha e "Tentar de novo" na lista de máquinas. Em `waiting`, `manual`, `unavailable` e `current` ela também segue em uso. Em `waiting`, a versão nova já está ao lado e o servidor de agora segue atendendo: o reinício só vem quando os turnos de lá acabam, e um turno que espera uma aprovação ou uma resposta da pessoa só acaba se ela puder responder.
- **Uma sincronização automática por remota a cada sessão do app.** Depois dela, se a versão de lá muda de novo (outra interface, de outra versão, a trocou), a remota fica `failed` com `contested`, sem receber trabalho, e só o botão (`remotes:align`) pede de novo: duas interfaces de versões diferentes não ficam trocando a versão de um servidor uma depois da outra.
- **Voltar do reinício pedido ainda na versão antiga** é `failed` (`install-failed`), sem receber trabalho.
- **O protocolo não muda:** `host:upgrade` é um canal a mais. Um servidor anterior a ele responde `unknown-channel` (`manual`); o primeiro salto a partir dele é à mão, pelo `install.sh` do pacote novo ([Instalar](#instalar)).

### Fora desta entrega

- O navegador embutido e o `localhost` dos sandboxes de uma máquina remota: só a conexão local se oferece como piloto do navegador.
- O sinal de um agente mexendo no navegador nas abas de uma máquina fora de foco (as aprovações, as perguntas e os chats não vistos aparecem, [acima](#máquinas-remotas)).
- O servidor sem interface no macOS e no Windows.
- Instalar o servidor na máquina remota pela interface.
- Assinar o pacote do servidor: o `.sha256` pega corrupção no caminho, não uma release adulterada.

## Linha de comando

```bash
node out/main/server.js serve              # roda o servidor (o padrão)
node out/main/server.js install            # instala o serviço do sistema e sobe
node out/main/server.js uninstall          # tira o serviço
node out/main/server.js pipe               # liga a entrada e a saída ao socket local do servidor
```

No pacote do servidor sem interface, os mesmos comandos pelo `bin/verbo-ade-server` (`verbo-ade-server serve`, `install`, `uninstall`, `pipe`).

Variáveis: `VERBO_PRIVATE_DIR` (a pasta privada), `VERBO_CONFIG_DIR` (no lugar de `~/.verbo-ade`), `VERBO_HEADLESS` (`1`: sem interface nesta máquina, sem a transcrição; o serviço instalado por um servidor assim sobe do mesmo jeito) e `VERBO_SERVER_HOME` (o `current` do pacote instalado, posto pelo comando do pacote: o serviço sobe o servidor por ele, e só com ele o servidor aceita `host:upgrade`).

## Segurança

- **Socket local:** é a única porta do servidor, e só o dono da máquina abre (0600). Nada escuta na rede, nem no servidor sem interface: a interface de outro computador entra pelo `ssh` da própria máquina, como o usuário dela, e o `pipe` só liga o stdio ao socket (não lê nem grava mais nada), depois de conferir que o socket é do próprio usuário.
- **`ssh` das máquinas remotas:** roda sem shell (o programa e os argumentos), com `--` antes do destino. A máquina, o usuário e a porta só entram depois de validados pelos schemas (a máquina nunca começa com `-`, que o `ssh` leria como opção), e o comando remoto é uma constante, nunca montado com texto da pessoa. As opções são fixas: sem terminal, sem agente e sem repasse de porta, e nunca pede senha (`BatchMode=yes`).
- **Chaves de host:** uma chave desconhecida nunca é aceita sozinha (`StrictHostKeyChecking=yes`). A pessoa vê a impressão digital (`remotes:probe`) e confirma (`remotes:trust`); o que fica guardado vai num `known_hosts` só do app, na pasta privada, que o `ssh` lê junto com o `~/.ssh/known_hosts` dela. A interface mostra e guarda **uma** chave por máquina, a mais forte que ela apresenta (ed25519; sem ela, ecdsa; sem ela, rsa): o `ssh-keyscan` lê as chaves que a máquina anuncia sem provar que ela tem a chave privada de cada uma, e guardar todas seria confiar em chaves que ninguém conferiu. Uma chave que mudou não é aceita pela interface.
- **Sem laço de autenticação:** as falhas que não se resolvem sozinhas (`untrusted`, `unauthorized`, `missing`, `incompatible`) não são tentadas de novo até a pessoa pedir (`remotes:reconnect`); um laço de login que falha é o que um fail2ban bloqueia. `offline` e `stopped` tentam de novo com espera crescente, até 30 s.
- **Pastas:** a privada e a de configuração que o servidor cria nascem só para o dono (0700).
- **O pacote do servidor:** o Node que vai dentro é o do `.node-version`, o instalador não roda como root nem mexe fora da pasta do usuário, e a release leva o `.sha256` do pacote ([Instalar](#instalar)).
- **A versão pedida pela interface:** a URL do download vem do `package.json` do pacote instalado (`releases`), nunca da interface, que só diz a versão; a versão é validada antes de entrar no caminho e na URL (`1.2.3` ou `1.2.3-beta.1`, sem `/` nem `..`, até 40 caracteres), e só `https:` é aceito (`http:` só no `127.0.0.1`, para reproduzir). O `.sha256` pega um download corrompido no caminho, não uma release adulterada: ele vem da mesma release. O `tar` extrai sem os donos do arquivo (`--no-same-owner`), numa pasta nova, e só o `install.sh` do pacote conferido (de onde saiu a versão pedida) roda, como programa e argumentos, com prazo, sempre com o usuário do servidor, nunca como root.
- **Terminal integrado:** os terminais dos sandboxes são shells de verdade na máquina, abertos pelo socket local.
- **Cofre:** os segredos ficam selados com AES-256-GCM numa chave do disco (0600), não no chaveiro do sistema: o servidor precisa deles no boot, antes de qualquer login. Quem lê a pasta privada lê os segredos, como acontece com os CLIs que guardam credenciais em arquivo.

## Recuperação dos turnos

Um turno não se perde quando o servidor para no meio dele (a máquina reinicia, o processo cai, o serviço é reiniciado):

1. O histórico (`messages.jsonl`) é a prova: um turno começa com `user` e termina com `end`. Um `user` sem `end` depois é um turno interrompido.
2. A sessão do provedor (o `session_id` do Claude Code, a thread do Codex) vai para o `chat.md` assim que o provedor a informa, logo no começo do turno, e não só no fim.
3. Quando o servidor sobe, o trabalho `recover` acha cada turno interrompido e o retoma, sem esperar ninguém abrir a interface. O histórico ganha a marca `{"type":"resume"}` e o provedor continua a mesma sessão, com um pedido para seguir de onde parou sem refazer o que já fez. Sem sessão (o turno caiu antes de o provedor informá-la), o texto da pessoa vai de novo.
4. Um turno retomado 3 vezes sem chegar ao fim é encerrado com um erro no histórico, para um turno que derruba o servidor não prender o servidor num ciclo. Um turno que nem consegue ser retomado (a conta do chat sumiu, por exemplo) também é encerrado com o motivo.
5. Uma conversa arquivada não é retomada nem encerrada: o boot a pula, e o turno interrompido fica no histórico como está. Ele volta no primeiro boot do servidor depois de a pessoa desarquivá-la (enquanto isso, ela pode mandar uma mensagem). Nenhum outro caminho começa turno nela: a mensagem da pessoa, a `delegate`, a `continue_agent`, a `run_subagents`, as rodadas dos evals e os gatilhos recebem `archived`.

O que se perde: um pedido de permissão que esperava a pessoa (o provedor pede de novo ao continuar) e o texto que ainda estava chegando, que não era gravado.

## Erros, prazos e órfãos

O servidor não cai por um erro de uma parte, nem espera para sempre:

- **Registro:** `<pasta privada>/logs/server.log`, uma linha JSON por entrada (`at`, `id`, `level`, `scope`, `message`, `error` com a pilha). Passou de 5 MB, ele vira `server.1.log` (até `server.5.log`; o mais velho sai). Cada linha também sai no stdout, que o serviço do sistema guarda. Uma chamada da interface cujo handler lança recebe `internal` com o id da linha (`registro <id>`), para achar o erro no arquivo.
- **Exceções:** um handler que lança vira `internal` (o socket segue atendendo); uma promessa rejeitada sem tratamento ou uma exceção sem `catch` vão para o registro e o servidor segue. Os laços de fundo (gatilhos, limpeza e saúde dos sandboxes) registram o erro do passo, descansam e seguem.
- **Git:** todo comando local do git é assíncrono, com prazo de 2 minutos (`VERBO_GIT_TIMEOUT_MS`); passou, ele é parado e a operação falha com `git-timeout`. O `fetch`/`push` da base têm o prazo de rede deles (30 s).
- **Comandos do sistema:** as consultas curtas ao sistema (o serviço do sistema, a tabela de processos no macOS e no Windows) param em 10 s, sem travar o servidor esperando.
- **Turno:** prazo máximo de 6 horas (`VERBO_TURN_TIMEOUT_MS`); passou, o turno é interrompido (como pelo botão de parar) e o histórico diz por quê. Quem vigia os prazos é o `TurnsRepository`, que já guarda os turnos em andamento.
- **Pedido sem pessoa:** num turno de gatilho (ninguém acompanha), um pedido de permissão ou perguntas é recusado depois de 10 minutos sem resposta (`VERBO_UNATTENDED_ASK_MS`), e o turno segue com a negativa. Assim o gatilho termina e os próximos disparos não são pulados.
- **Esperas longas:** uma ferramenta do app (esperar os testes) e a vez na fila de comandos seguram o turno por até 2 horas (`VERBO_LONG_WAIT_MS`), no Claude Code e no Codex.
- **Órfãos:** cada comando supervisionado (a aplicação de um sandbox, os passos da cópia, os scripts dos evals, os comandos em background dos agentes) roda no próprio grupo de processos, anotado em `<pasta privada>/supervised.json` com a identidade do líder (o boot e a hora em que nasceu); o supervisor é um só, montado antes dos comandos e dos sandboxes, que dividem esse livro. Ao subir, antes de qualquer comando novo, o servidor para à força os grupos de uma vida anterior que ainda são os mesmos processos (um pid reaproveitado tem outra identidade). Assim uma queda sem SIGTERM não deixa a aplicação de um sandbox rodando.
- **Sandboxes sem limite de tempo:** a aplicação de um sandbox não tem prazo, de propósito: ela é um servidor que fica no ar até a pessoa (ou o agente) parar, e a limpeza apaga o sandbox depois de 1 hora sem uso. Os passos de `setup` e `seed` também não têm prazo (uma instalação pode levar muito); eles rodam sem entrada (`stdin` fechado), então não ficam presos esperando alguém digitar, e um passo travado aparece no log do sandbox e para pelo botão de parar.

## Janela de contexto

No fim de cada turno, o histórico ganha um evento `usage`: os tokens em uso e o tamanho da janela. No Claude Code, o servidor lê o `/context` da sessão (o `getContextUsage` do SDK, no modo `summary`, sem contar tokens de novo) e o uso vem dividido em partes: sistema, MCP, agentes, memória, skills, mensagens e a reserva de compactação. As ferramentas adiadas não entram, e o livre é o que sobra. Se o Claude Code não responde em 10 segundos, fica o total que a última resposta contou. O Codex só diz o total. O último uso também vai para o `chat.md` (`context`), e é de lá que a seção lateral do chat lê a janela de cada agente da conversa, um depois do outro.

No meio do turno, o Claude Code também manda leituras parciais (`usage` com `live: true`): o total da última resposta do modelo, cada vez que ele anda pelo menos 2 mil tokens (as respostas de subagentes não contam). A leitura parcial vai para o `chat.md` com o tamanho da janela da leitura anterior, e a seção lateral avisa que as partes chegam no fim do turno. Assim um orquestrador num turno longo mostra quanto já ocupa. O Codex só diz o uso no fim do turno.

## Rotinas

`jobs`, na montagem do servidor (`src/server/index.ts`), recebe trabalhos de fundo (`Job`, em `src/shared/kernel/job.ts`) que começam quando o servidor sobe (no boot, sem interface) e param quando ele sai. A recuperação dos turnos é o primeiro deles.

O agendador dos gatilhos (`triggers`, montado em `src/server/assembly/triggers.ts`) é outro: ao subir e a cada horário (no máximo a cada minuto), ele confere os gatilhos ligados para a pessoa nos projetos abertos e dispara o agente de cada horário que passou sem disparo, mesmo com a máquina desligada naquela hora. Veja [automacoes.md](automacoes.md).

## Uso de tokens

Cada turno cujo provedor informa o consumo grava uma linha em `usage/tokens/AAAA-MM.jsonl`, na pasta privada: a hora, a conta (id, provedor e nome), o agente do chat (nenhum num chat livre ou numa sala), o modelo, o projeto e os tokens (`input.total` inclui o cache lido e escrito quando reportados; `output` conta a saída). Nada vai para os repositórios dos projetos. Uma linha que não vale é pulada na leitura.

`tokens:summary` devolve o uso dos últimos dias (até 366), com os dias no fuso de quem pede: o total de cada conta por dia e as fatias por conta, agente, modelo e projeto. Cada gravação avisa os clientes (`tokens:changed`). Na interface, a seção **Uso** das Configurações mostra esse uso junto com o uso do plano de cada conta; o popover da barra de status continua com o plano.

O PR da branch de um chat (`chats:pull`) vem da cópia de trabalho do chat (a da tarefa, ou a que a conversa criou com `create_worktree`), do repositório do `origin` dela e do PR mais novo da branch. O servidor responde sempre do que já sabe (o `PullsRepository`, só na memória: nada fica gravado) e só consulta o GitHub quando a branch vence:

- **Quem pede.** O selo da barra e do bench (`usePull`) lê ao aparecer e a cada minuto, só com a janela à mostra, e de novo quando ela volta a ficar; com a janela escondida, ou sem cliente, nada é lido. O `chats:changed` (um turno, uma mensagem vista) não relê.
- **Prazos por estado.** Merged ou fechado não vence mais; aberto com checks pendentes vence em 2, 4, 8 e 10 minutos enquanto nada muda (volta aos 2 quando muda); aberto sem pendentes vence em 30 minutos (um check refeito fora do app não muda o PR); sem PR, só pelo detector. Depois de abrir, de um push ou de um commit novo na ponta, um PR aberto conta como pendente nos primeiros prazos (os checks podem nem ter aparecido). Sem o detector, aberto sem pendentes e sem PR vencem em 15 minutos.
- **Detector.** A cada 3 minutos por repositório, enquanto alguém pede uma branch dele (as pedidas nos últimos 3 minutos), a lista REST dos 100 PRs que mudaram por último, condicional (`ETag`): um 304 não gasta a cota e diz que nada mudou; num 200, só as branches cujo PR é novo ou mudou entram na consulta. Uma branch pedida pela primeira vez é consultada mesmo assim.
- **Consulta agrupada.** Os pedidos que chegam em 250 ms viram uma query GraphQL por repositório (lotes de 50 branches, o PR mais novo de cada uma, poucos pontos por lote), com as branches que venceriam no minuto seguinte junto; as leituras da mesma branch com uma consulta em andamento esperam a mesma resposta. A primeira conta com resposta definitiva encerra (sem PR também é resposta); a que não vê o repositório ou está sem orçamento passa à seguinte. Uma falha deixa a resposta anterior e só tenta de novo em 2 minutos.
- **Eventos do app.** Abrir o PR, mandar a branch (`push_branch`, `push_pull_request_branch`), revisar e fazer o merge vencem a branch uma vez: o selo relê na próxima amostra.

Quanto uma mudança demora a aparecer no selo, com a janela à mostra: feita pelo app (abrir, push, revisar, merge), até a próxima amostra (≤ 60 s); feita fora do app (PR novo, estado, título, revisão), ≤ 4 minutos (o detector e uma amostra); um check que termina, ≤ 11 minutos (10 + 1); um check refeito fora do app, ≤ 31 minutos; sem o detector, ≤ 16 minutos. Com a janela escondida, na volta dela.

Todo `gh` do app passa pelo orçamento do `GithubCliAdapter`, por conta e por recurso da cota (GraphQL, REST, busca): o restante real (`gh api rate_limit`, que não gasta a cota, lido antes da primeira chamada da conta, de novo quando a leitura tem mais de 60 s e há chamada a fazer, e depois de cada chamada da ferramenta `github`) menos o debitado desde a leitura (as em voo inclusive). O app gasta no máximo 40% do limite de cada recurso por janela, e as leituras de fundo (o selo, o detector, a fila dos gatilhos) 20%; as leituras de fundo só rodam com 30% ou mais restando, e nada roda abaixo de 10%. Uma chamada da ferramenta `github` entra no gasto do app pelo pior caso (40 pontos de GraphQL) só até a releitura seguinte: na mesma janela, o que o restante caiu de verdade acerta o gasto, e as leituras dos agentes não travam as ações com cota de sobra. Sem saldo, a chamada é recusada sem rodar o `gh`, com o recurso e a hora em que a cota volta; um rate limit dito pelo GitHub bloqueia aquele recurso da conta até o reset (15 minutos sem o reset; 60 s no secundário); o login e o `rate_limit` nunca são bloqueados. Com o restante ilegível, as leituras de fundo não rodam e as pedidas param num teto conservador (10% do limite padrão). A ferramenta `github` recusa `--paginate`, `--limit` acima de 100 e `gh api graphql`.

Sem orçamento, ninguém repete sozinho: o selo fica com a última resposta até o vencimento seguinte com saldo; a fila dos gatilhos pula a olhada (o log diz o recurso e a hora) e anda na primeira depois do reset; `wait_pull_request_checks` responde na hora com os últimos checks e a hora; as outras ferramentas (`open_pull_request`, `review_pull_request`, `merge_pull_request`, `push_pull_request_branch`, `rename_branch`, `github`) devolvem o erro com o recurso e a hora, o log fica com o aviso, e a conversa segue para chamar de novo.

O que se garante: o app sozinho nunca leva o restante real de um recurso abaixo de 10% e para as leituras de fundo em 30%, quem quer que tenha gasto o resto; as chamadas automáticas ficam nos prazos acima. O que não se garante: o `gh` ou o `curl` rodados direto no shell dos agentes, o uso da própria pessoa, outras máquinas e outros apps na mesma conta (o app só os vê pelo restante, e para antes), e uma versão instalada antes desta, até atualizar.
