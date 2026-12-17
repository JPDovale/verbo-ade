# O servidor do Verbo

Os agentes, as salas, os chats e as contas moram num **servidor** separado da interface: um processo de Node puro (sem Electron), que sobe com o sistema e continua rodando quando a janela fecha. A interface (o app Electron) é só um cliente do servidor desta máquina.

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
4. `event` (nome, dados) é o caminho do servidor avisar os clientes por conta própria (`TransportProvider.broadcast`). Por enquanto nenhuma tela escuta: a interface continua relendo o que precisa.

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

## Linha de comando

```bash
node out/main/server.js serve              # roda o servidor (o padrão)
node out/main/server.js install            # instala o serviço do sistema e sobe
node out/main/server.js uninstall          # tira o serviço
```

Variáveis: `VERBO_PRIVATE_DIR` (a pasta privada) e `VERBO_CONFIG_DIR` (no lugar de `~/.verbo-ade`).

## Segurança

- **Socket local:** é a única porta do servidor, e só o dono da máquina abre (0600). Nada escuta na rede.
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
- **Órfãos:** cada comando supervisionado (a aplicação de um sandbox, os passos da cópia, os scripts dos evals) roda no próprio grupo de processos, anotado em `<pasta privada>/supervised.json` com a identidade do líder (o boot e a hora em que nasceu). Ao subir, antes de qualquer comando novo, o servidor para à força os grupos de uma vida anterior que ainda são os mesmos processos (um pid reaproveitado tem outra identidade). Assim uma queda sem SIGTERM não deixa a aplicação de um sandbox rodando.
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
