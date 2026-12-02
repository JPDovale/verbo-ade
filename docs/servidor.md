# O servidor do Verbo

Os agentes, as salas, os chats e as contas moram num **servidor** separado da interface: um processo de Node puro (sem Electron), que sobe com o sistema e continua rodando quando a janela fecha. A interface (o app Electron) é só um cliente: ela fala com o servidor desta máquina ou com um remoto (uma VM, outra máquina da rede privada).

```
[sistema] ──boot──▶ servidor (out/main/server.js)
                      ├─ módulos: agents, rooms, chats, connections, settings, host, devices
                      ├─ os turnos rodam aqui (e seguem sem a interface)
                      ├─ socket local: private/server.sock (0600) · pipe no Windows
                      ├─ rede (opcional): ws(s)://host:porta, só com token de máquina pareada
                      └─ trabalhos de fundo (jobs): a retomada dos turnos e, depois, as rotinas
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
node out/main/server.js metrics /caminho/do/projeto                       # relatório dos arquivos do clone
node out/main/server.js metrics /caminho/do/projeto --refresh             # atualiza os PRs e emite o relatório
```

O `network` só grava o `server.json`: reinicie o serviço depois (`systemctl --user restart verbo-ade`). Pela interface, o acesso pela rede é aplicado na hora (`host:network`).

Variáveis: `VERBO_PRIVATE_DIR` (a pasta privada) e `VERBO_CONFIG_DIR` (no lugar de `~/.verbo-ade`).

## Servidor numa VM (sem interface)

1. Na sua máquina: `pnpm build`. Copie para a VM o `out/`, o `package.json` e o `pnpm-lock.yaml`.
2. Na VM (Node 24, com `g++`, `make` e `python3`): `pnpm install --prod --ignore-scripts`, `pnpm rebuild node-pty` (o terminal integrado compila no Linux) e `node out/main/server.js install`.
3. Ligue a rede no endereço da rede privada (Tailscale, WireGuard…): `node out/main/server.js network <ip-privado> 7420` e reinicie o serviço.
4. `node out/main/server.js pair` mostra um código. Na interface, em Configurações, adicione o servidor com o endereço `ws://<ip-privado>:7420` e o código.

O código do repositório (as pastas de trabalho das contas e dos agentes) precisa estar na VM: os agentes rodam lá.

## Segurança

- **Socket local:** só o dono da máquina abre (0600), e ninguém precisa de token nele.
- **Rede:** desligada por padrão. Ligada, toda conexão precisa do token de uma máquina pareada, conferido a cada chamada: revogar uma máquina corta o acesso dela na hora. O código de pareamento é curto, de uso único e vale 10 minutos.
- **Cifra do tráfego:** sem TLS, o servidor conta com a rede privada para cifrar (uma VPN em malha, como Tailscale ou WireGuard). Exposto fora dela, ligue o TLS (`--tls`) ou ponha um proxy com TLS na frente.
- **Terminal integrado:** os terminais dos sandboxes são shells de verdade na máquina do servidor; quem tem o token de uma máquina pareada pode abri-los, como já pode rodar agentes.
- **Cofre:** os segredos ficam selados com AES-256-GCM numa chave do disco (0600), não no chaveiro do sistema: o servidor precisa deles no boot, antes de qualquer login, e numa VM sem chaveiro. Quem lê a pasta privada lê os segredos, como acontece com os CLIs que guardam credenciais em arquivo.
- **Interface:** os tokens desta máquina nos servidores remotos ficam no chaveiro do sistema (safeStorage).

## O que ainda depende da máquina do servidor

- As pastas de trabalho (`cwd` das contas e dos agentes) e as imagens que um agente mostra são da máquina do servidor.
- O login por assinatura de uma conta roda o CLI no servidor. Com um servidor remoto, o fluxo que pede para colar um código funciona; o que espera um retorno em `localhost` (o login do Codex) não.

## Recuperação dos turnos

Um turno não se perde quando o servidor para no meio dele (a máquina reinicia, o processo cai, o serviço é reiniciado):

1. O histórico (`messages.jsonl`) é a prova: um turno começa com `user` e termina com `end`. Um `user` sem `end` depois é um turno interrompido.
2. A sessão do provedor (o `session_id` do Claude Code, a thread do Codex) vai para o `chat.md` assim que o provedor a informa, logo no começo do turno, e não só no fim.
3. Quando o servidor sobe, o trabalho `recover` acha cada turno interrompido e o retoma, sem esperar ninguém abrir a interface. O histórico ganha a marca `{"type":"resume"}` e o provedor continua a mesma sessão, com um pedido para seguir de onde parou sem refazer o que já fez. Sem sessão (o turno caiu antes de o provedor informá-la), o texto da pessoa vai de novo.
4. Um turno retomado 3 vezes sem chegar ao fim é encerrado com um erro no histórico, para um turno que derruba o servidor não prender o servidor num ciclo. Um turno que nem consegue ser retomado (a conta do chat sumiu, por exemplo) também é encerrado com o motivo.

O que se perde: um pedido de permissão que esperava a pessoa (o provedor pede de novo ao continuar) e o texto que ainda estava chegando, que não era gravado.

## Rotinas

Ainda não existem. O lugar delas está pronto: `jobs`, na montagem do servidor (`src/server/index.ts`), recebe trabalhos de fundo (`Job`, em `src/shared/kernel/job.ts`) que começam quando o servidor sobe (no boot, sem interface) e param quando ele sai. A recuperação dos turnos é o primeiro deles.

## Métricas de execução

Uma tarefa delegada num projeto ganha um arquivo `.verbo/metrics/runs/AAAA/MM/DD/<id>.json` na raiz do projeto. A data é a do início em UTC. O arquivo só é publicado quando terminam todas as chamadas, com a árvore de agentes, os tempos, as rodadas de evals e as referências aos PRs. Os IDs usados por `parentId` pertencem ao próprio arquivo. Uma retomada do servidor mantém o ID. Uma nova delegação à mesma conversa já encerrada ganha outro ID e registra `previousExecutionId`.

As métricas contam **tarefas**: cada delegação da conversa da pessoa (a que ganha uma cópia de trabalho nova) começa uma, com todo o fluxo de agentes que nasce dela. Cada execução grava o `taskId` do fluxo (o ID da primeira execução dele). Quem delega de dentro do fluxo passa a tarefa a quem recebe, mesmo depois de uma pausa, e uma mensagem da pessoa a um agente do fluxo é mais uma execução da mesma tarefa. A conversa da pessoa não fica com tarefa nenhuma: uma nova orquestração começada nela é outra tarefa. Uma tarefa é de **fluxo** ou de **iteração** (`mode` da execução; sem ele, fluxo): a conversa da pessoa numa worktree (a que ela escolheu ao abrir o chat, ou a que o agente criou com `create_worktree`, marcada em `metrics/iterations`) é uma tarefa de iteração, com uma execução por turno dela. Diferente das de fluxo, ela não termina no PR: o PR aberto conta para ela e a iteração continua na mesma tarefa até a pessoa marcá-la como concluída (o botão no cabeçalho do chat, ou o clique direito no chat da barra; `metrics/concluded`). A próxima mensagem depois disso começa outra tarefa, e reabrir a tarefa a devolve à anterior. Se a pessoa delega de dentro da iteração, quem recebe trabalha num fluxo da mesma tarefa, numa execução própria que só carrega as mensagens dali em diante, e a tarefa passa a ser de fluxo. As interações humanas por PR da janela de métricas contam só as tarefas de fluxo: a iteração tem muitas mensagens da pessoa por natureza. Conversas fora de uma worktree, sem delegação, não viram execução nem tarefa. O vínculo de cada conversa com a tarefa fica nos dados privados (`metrics/flows`). A duração da tarefa é a união dos intervalos das execuções, sem a espera pela pessoa entre elas. Registros antigos, sem `taskId`, se juntam pela execução anterior.

Um PR aberto por uma conversa de um fluxo é gravado na tarefa assim que é aberto, em `.verbo/metrics/tasks/<tarefa>/<dono>--<repo>--<número>.json`, mesmo num turno que não virou execução. Vale tanto o PR aberto pela ferramenta `open_pull_request` quanto o que o agente abre por um comando do shell (`gh pr create`): o turno acompanha o resultado de cada comando e liga o PR que a saída mostra ao chat, como aberto pelo agente; ao subir, o servidor varre os históricos dos chats de projeto atrás dos que ainda não contam. Quando o servidor sobe e a cada 15 minutos, ele confere que todo PR vinculado a uma conversa de um fluxo está na tarefa (o `metrics` da linha de comando faz o mesmo antes do relatório).

`tokens.input.total` inclui leitura e escrita do cache quando reportadas. `tokens.output` conta a saída separadamente. `measuredTurns` indica quantos dos `turns` têm consumo disponível. A árvore contabiliza as chamadas feitas pelo Verbo, e os dados gravados são os metadados do esquema de métricas. Prompts, saídas de ferramentas, anexos e IDs de sessão ficam no histórico local.

`open_pull_request` registra a URL e `openedByAgent`, distinguindo abertura confirmada de um PR já existente. A cada 15 minutos, com uma conta GitHub conectada, o servidor consulta os PRs dos projetos abertos. Merge, fechamento, reabertura, revert e correções ficam em arquivos independentes em `.verbo/metrics/pull-requests/<dono>/<repo>/<número>/`.

Para um PR criado pela execução, `humanInteractionsBeforeOpen` registra a contagem acumulada até a confirmação do GitHub. `messages` inclui a mensagem que originou a delegação e as mensagens humanas ligadas a retomadas da mesma tarefa. `answers` conta cada resposta enviada pela interface a uma solicitação de permissão ou a um formulário de perguntas, inclusive nos subagentes. O painel soma os dois números e mostra a contagem por PR. Chamadas de agentes, retries automáticos e ações posteriores à abertura ficam fora da contagem desse PR. O campo fica ausente em registros sem medição e em vínculos com PRs já existentes.

Um PR mergeado conta como `accepted` após uma consulta bem-sucedida pelo menos sete dias depois do merge, sem evidência de revert ou correção. O servidor reconhece revert pelo SHA do merge no commit de revert ou pela referência de um PR de revert mergeado. Uma correção entra como `fixed` quando um PR mergeado ou commit na mesma base cita explicitamente o PR original, por exemplo `Fixes #123`. Um PR relacionado com sinais de correção suscita `needs-review`. Use `--refresh` para consultar correções ou reverts que chegaram depois do acompanhamento automático. Uma execução com vários PRs conta como aceita quando todos chegam a `accepted`.

Os JSONs entram pelo fluxo normal de commits do projeto. O relatório lê somente esses arquivos e funciona em qualquer clone com os registros versionados, inclusive sem o histórico local.

Na interface, o ícone **Métricas** no cabeçalho do projeto abre, por tarefa e em gráficos, os indicadores, os desfechos, as tarefas por dia, a duração das últimas, as interações humanas por PR, os tokens por agente e modelo e o histórico; a janela se atualiza sozinha. Passar o mouse num PR mostra o que o GitHub diz dele agora (título, linhas adicionadas e removidas, checks, revisão), lido pela conta conectada. O vínculo criado por `open_pull_request` aparece já durante a tarefa. A seção **Pull requests** abre à direita, junto ao ambiente e aos testes. Na barra esquerda, o atalho aparece ao lado do chat ou da sala enquanto houver PR aberto. A associação do PR com o chat fica nos dados privados do servidor.
