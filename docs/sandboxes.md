# Branch base, worktrees e sandboxes

Os dois nomes não se misturam:

- **Worktree**: um espaço isolado do código, uma pasta própria com a cópia dos arquivos, numa branch dela (uma branch nova, `verbo/…`; o git não deixa a mesma branch em duas worktrees). É onde um chat ou uma tarefa trabalha.
- **Sandbox**: onde a aplicação roda, com portas e containers só dele. É iniciado na pasta do projeto ou a partir de uma worktree. Uma worktree em que nada foi iniciado não é um sandbox: não aparece na galeria; no chat dela, a seção Ambiente a lista em **Worktrees**, com o botão de iniciar o sandbox.

**Apagar um sandbox apaga a worktree dele** (a branch fica). Antes disso o app confere a pasta: com mudança sem commit, ou commit que não está em nenhuma branch remota nem na base, a exclusão é recusada e nada é parado. O sandbox da pasta do projeto (ou de uma pasta que o app não criou) só perde o registro e os containers.

Um projeto (um repositório git com a `.verbo`) tem uma **branch base** e pode ter vários **sandboxes**: a aplicação subindo numa pasta que já existe (a pasta do projeto, ou a worktree de um agente), na branch em que ela está, com portas e containers só dela. O sandbox não cria cópia nem branch: quem cria os ambientes de execução são os agentes, nas worktrees das tarefas. Vários sandboxes do mesmo projeto rodam ao mesmo tempo, sem disputar portas nem containers entre si nem com quem desenvolve.

Na barra lateral, cada projeto tem o grupo dele, com um botão de testes no cabeçalho (o frasco), o da galeria (onde se cria um agente, uma sala ou um sandbox, em que a aplicação sobe na pasta do projeto) e o "+", que começa um chat no projeto na hora; o seletor da branch base fica nas **Configurações do projeto** (botão direito no projeto). Os sandboxes não são listados na barra: o de uma conversa aparece no painel ao lado dela.

Num chat de um projeto, a janela ganha à direita a seção **Ambiente** quando um sandbox sobe onde a conversa trabalha (a cópia da tarefa, ou o projeto) ou quando ela pede um teste. A seção é do chat aberto e troca com ele. De cada sandbox, numa linha que se abre: o ponto de estado, a branch e subir ou parar; aberta, as portas, só o número; pressionar uma porta abre `localhost` nela no navegador do app. Um chat comum conta só o dele: chamar um agente não traz para cá o sandbox nem os testes da tarefa, que ficam no chat do agente. Um chat de agente ou de sala soma também os chats que nasceram dele (em qualquer nível). Os testes são todos os que esses chats pediram, os do código das cópias e sandboxes deles e os das branches dessas cópias (o `tests:list` filtra por `chats`, `sources` e `branches`), os que andam primeiro. Pastas e branches só contam execuções a partir do começo da conversa (`since`): um nome de branch volta a existir em outra tarefa depois de apagado ou renomeado, e os testes daquela tarefa não aparecem nesta. Os chats que pediram são únicos e contam sempre. Recolhida, fica uma faixa com um ponto por sandbox e um por execução; recolher vale para todas as janelas e é lembrado.

Cada sandbox dessa seção tem um botão de **terminal**, que abre uma seção à esquerda (o conteúdo encolhe): a saída da aplicação (é a primeira tela quando ela está no ar) e shells, quantos quiser pelo "+", podendo dividir em duas telas, uma em cima da outra. A divisa à esquerda muda a largura (lembrada), maximizar cobre o chat e a seção Ambiente sem desmontá-los, e fechar o terminal à mostra (ou um `exit` sem erro) volta à saída. A saída vem com as cores: como a aplicação roda sem terminal, ela sobe com `FORCE_COLOR`, `CLICOLOR_FORCE` e `COMPOSE_ANSI` (o `env` da receita vale por cima); os agentes continuam lendo o texto limpo. O shell é o padrão da conta (o do `passwd`), na pasta do sandbox e com o ambiente da aplicação (as portas e o `docker` dele). As sessões continuam abertas com a seção recolhida, até a pessoa fechar a aba, o sandbox ser apagado ou o servidor sair. Os ícones de prompts como o powerlevel10k usam as Nerd Fonts instaladas na máquina.

## A branch base

Fica no `.verbo/verbo.yaml` (`base: main`), versionada: é a base do time, não de uma pessoa. É de onde a janela de criar um sandbox começa. Só uma branch que existe no repositório é aceita; sem escolha, vale a branch em que a pasta do projeto está.

## A receita: `.verbo/sandbox.yaml`

Como a aplicação sobe, versionado com o projeto:

```yaml
version: 1
setup: # antes da primeira subida, na ordem
  - pnpm install
seed: # os dados do sandbox, depois do setup, também só na primeira subida (a fila de testes não roda)
  - pnpm --filter api db:reset
run: pnpm dev # uma linha do shell, na raiz da cópia
ports: # cada sandbox recebe portas só dele nessas variáveis
  - env: PORT
    open: true # a que diz que a aplicação subiu (vira o endereço); sem open, a primeira
    default: 3333 # a porta de sempre: localhost:3333 nos .env copiados vira a do sandbox
  - env: API_PORT
    name: API # opcional: o serviço que escuta nela (os agentes e a interface mostram)
env: # variáveis a mais; ${VARIAVEL} vira o valor do sandbox
  DATABASE_URL: postgres://localhost:5432/app_${SANDBOX_ID}
  VITE_API_URL: http://localhost:${API_PORT}
copy: # arquivos de fora do git, copiados da pasta do projeto (com as variáveis trocadas)
  - .env
  - apps/api/.env
compose: # os composes que o sandbox isola (veja abaixo)
  - apps/api/docker-compose.yml
  - apps/api/docker-compose.observability.yml
```

- As portas de sempre viram as do sandbox onde aparecem como porta, nos `.env` copiados, nos valores de `env` e nos composes: num endereço (`localhost:5432`, `127.0.0.1:4317`, `host.docker.internal:4317`), no padrão de uma variável (`${GRPC_PORT:-4317}`) e numa linha de porta (`REDIS_PORT=6379`, `PORT=3333`). As portas de sempre são as `default` da receita e as publicadas nos composes. Porta fixa no código (fora disso) o sandbox não reescreve: ela precisa vir de uma variável.
- Além das portas, o sandbox recebe `SANDBOX_ID`, `SANDBOX_NAME` e `COMPOSE_PROJECT_NAME=verbo-<id>` (os containers de um sandbox não se misturam com os de outro).
- O ambiente da aplicação é o do servidor sem as variáveis do Verbo e as credenciais dos provedores e do git (`VERBO_`, `ANTHROPIC_`, `CLAUDE*`, `OPENAI_`, `CODEX_`, `GH_`, `GITHUB_`, `GIT_`, `ELECTRON_`), mais as da receita.
- Sem receita, a janela de criar mostra uma **mapeada do repositório** (o gerenciador de pacotes pelo lockfile, o script `dev` ou `start` do `package.json`, as variáveis `*PORT` dos `.env` de exemplo e o `.env`, para copiar), para ajustar e gravar. A receita só grava se for válida. Um agente também pode escrevê-la: é um arquivo do repositório.
- O **`seed`** deixa os dados do sandbox prontos (subir o banco, restaurar um dump, migrar, popular): roda depois do `setup`, na mesma primeira subida e com o mesmo ambiente (o `docker` do sandbox à frente, os `.env` copiados), então o banco que ele prepara é o do sandbox. Um passo que falha deixa o sandbox caído e a cópia sem preparar: a próxima subida tenta de novo. As vagas da fila de testes não rodam o `seed`: cada execução começa com o banco vazio e o derruba no fim.
- Vale a receita da **pasta do projeto** (a que a interface mostra e grava), para qualquer sandbox, de qualquer branch.

## Vários containers: `compose`

Um projeto com docker compose costuma fixar tudo o que impede dois ambientes lado a lado: `container_name`, o `name:` do projeto, as portas publicadas no host e os endereços entre os containers e o host (`host.docker.internal:4317`). Os scripts do projeto ainda chamam o compose de jeitos diferentes (`docker compose up` na pasta, `docker compose -p observabilidade -f outro.yml up`). Para cada arquivo de `compose`, o sandbox:

1. **Reescreve uma cópia** (em `sandboxes/<id>.docker/`, fora da cópia do repositório, que fica limpa no git): sem `container_name`, com o `name:` do sandbox, cada porta publicada numa porta reservada do sandbox (curta, longa, com intervalo ou com variável, `${BIND:-0.0.0.0}:${GRPC:-4317}:4317`) e as portas de sempre trocadas nos valores. Âncoras e comentários ficam.
2. **Põe um `docker` do sandbox à frente no PATH** da aplicação: todo `docker compose` rodado no sandbox (pelos scripts, pelo turbo, por um agente) é levado à cópia reescrita do arquivo que ele usaria (com `-f`, pelo `COMPOSE_FILE` ou pelo arquivo padrão da pasta), com a pasta do projeto de sempre (`--project-directory`, para os caminhos relativos, as montagens e o `.env` valerem) e num projeto só do sandbox (`<projeto>-<id>`, inclusive quando o script passa `-p`). O resto do `docker` passa direto.
3. **Dá uma variável a cada porta publicada** (`COMPOSE_POSTGRES_5432`, `COMPOSE_OTEL_COLLECTOR_4317`…), para usar na receita.
4. **Desliga os serviços que não foram escolhidos**: quem sobe o sandbox pela `sandbox_start` pode dizer em `services` quais serviços dos composes sobem (`[postgres, redis]`). Sobem eles e os de que dependem (o `depends_on`, também de outro compose da receita); os outros ganham, na cópia, um `profile` que ninguém liga (`verbo-desligado`), e o `docker compose up` sem nomes os pula. Um script que nomeia o serviço (`docker compose up embedding-inference`) ainda o sobe: o compose liga o profile de quem é nomeado. A escolha fica no registro do sandbox (`services`) e vale para as próximas subidas; `allServices: true` volta a ligar todos. Sem escolha, todos sobem. As portas dos desligados continuam reservadas, para ligar depois sem trocar nada.

Os containers falam entre si pelo nome do serviço (a rede é do projeto do sandbox), e com o host pelas portas do sandbox. Parar o sandbox para os containers dele (os dados ficam); apagar derruba os projetos dele com os volumes e devolve à pessoa a posse do que os containers criaram como root na cópia (as pastas montadas), usando uma imagem que o próprio sandbox já tinha.

Testado no bravocop: dois sandboxes ao mesmo tempo, de branches diferentes, cada um com postgres, redis, o simulador de e-mail e a observabilidade (grafana, prometheus, loki, tempo, otel), a API Nest com as migrations aplicadas no próprio banco e o front Vite apontando para a própria API, sem tocar nos containers `brave-*` de fora.

## A fila de testes

Num projeto com várias threads (agentes, cada um na sua worktree), cada uma precisa rodar os seus testes sem atrapalhar as outras. A receita diz quais são as baterias e quantas execuções rodam ao mesmo tempo nesta máquina:

```yaml
tests:
  parallel: 2 # vagas: execuções ao mesmo tempo; as outras esperam na fila
  envFile: .verbo/tests.env # opcional: variáveis só dos testes, no formato de um .env
  suites:
    - id: unit
      name: Unitários
      run: pnpm --filter api test
      timeout: 1200 # segundos (padrão 1800); passou, a bateria para e conta como falha
    - id: e2e
      run: pnpm --filter api docker:test:up && pnpm --filter api test:e2e
      timeout: 3600
```

- **O pedido** testa o código da pasta de quem pede (o projeto, um sandbox, a worktree de um agente) **como está no momento do pedido**: uma foto com o que está commitado, no stage, fora dele e os arquivos novos (menos os ignorados), presa em `refs/verbo/tests/<id>` até a execução acabar. O índice e os arquivos de quem pede não mudam, e o que ele mudar depois não entra nessa execução.
- **A fila** é do projeto, nesta máquina: a execução mais antiga ganha a vaga livre de número menor. Dar a vaga acontece numa volta só do servidor: duas execuções nunca pegam a mesma vaga.
- **Cada vaga** é uma worktree reaproveitada (`sandboxes/tests-<projeto>-<n>-…`), registrada como um sandbox de tipo `slot`: reserva portas na mesma fila dos sandboxes (as portas de uma nunca vão para outra) e tem o mesmo isolamento, com os `copy` (com as portas dela), os composes (num projeto só dela) e o `env` da receita. A foto entra no lugar a cada execução (`checkout --detach --force` e `clean`, sem apagar os ignorados: as dependências ficam). O `setup` roda de novo quando ele ou o código da foto muda (a árvore do commit): ele também gera código e compila pacotes (o client do Prisma, o `dist` de um pacote), que não podem ficar de uma foto anterior. A mesma foto de novo não roda o setup.
- **As variáveis dos testes** (`envFile`, opcional) ficam num arquivo da pasta do projeto, no formato de um `.env` (`NOME=valor`, com `export` ou não, aspas e comentários): o que só os testes usam (`NODE_ENV=test`, credenciais de mentira, o endereço do banco de teste). Elas entram no ambiente das baterias **por cima de todas as outras** (as da receita e as portas), com as portas da vaga no lugar, como no `env` da receita: `${COMPOSE_POSTGRES_TEST_5432}` vira a porta da vaga, e `localhost:5432`, também. O arquivo é lido da pasta do projeto a cada execução (como a receita), então não precisa estar commitado; sem ele, a execução dá erro.
- **A base do código** vai a cada bateria em `VERBO_BASE`, sem o `origin/`: a branch de onde a pasta de quem pediu saiu (a cópia de uma tarefa, um sandbox) ou, numa pasta que não é sandbox, a base do projeto (`.verbo/verbo.yaml`). Sem nenhuma, a variável não vai. É o que as baterias que comparam a branch com a base usam (`git diff "origin/$VERBO_BASE...HEAD"`). Os scripts dos evals dos agentes também a recebem, com a base da cópia da tarefa.
- **As aprovações da pessoa** na branch da execução vão em `VERBO_APPROVALS`: o caminho de um JSON com os itens que ela aprovou (veja [pastas-do-usuario.md](pastas-do-usuario.md), nos evals). Sem aprovação na branch, a variável não vai.
- **A saída na interface:** na seção Ambiente de um chat, abrir uma execução lista as baterias com o resultado de cada uma; pressionar uma, ou "Abrir a saída", mostra a saída da execução (um arquivo só) num terminal ao lado, na parte da bateria, com uma aba para cada uma. Para ela vir com cores, as baterias rodam com `FORCE_COLOR`, `CLICOLOR_FORCE` e `COMPOSE_ANSI` (o `env` da receita e o `envFile` valem por cima).
- **As baterias** rodam uma depois da outra, cada uma com o seu limite. No fim, os containers da vaga caem com os volumes: a próxima execução começa com bancos e filas limpos.
- **Os agentes** pedem pelas ferramentas `run_tests` (as baterias, ou todas; por padrão espera e devolve o resultado de cada uma, com o fim da saída das que falharam; com `wait: false`, só põe na fila), `test_run` (como está uma execução, ou espera ela acabar) e `cancel_tests` (cancela uma execução que a própria conversa pediu; a de outra é recusada). O relatório de uma execução que terminou diz o caminho do log completo (`~/.verbo-ade/tests/<id>/output.log`). Cada execução guarda quem a pediu (a conversa e, quando é a de um agente, o slug dele), que a janela dos testes mostra. Elas aparecem nos chats de um projeto que tem `tests` na receita, nos dois provedores e em qualquer conversa, nova ou retomada. No Claude Code, entram pelo MCP do próprio turno; no Codex, por um servidor MCP do Verbo nesta máquina (`http://127.0.0.1:<porta>/mcp/<segredo do turno>`), que o servidor sobe na primeira vez e que vai na configuração da thread a cada turno (o app-server do Codex só aceita ferramentas próprias ao abrir uma thread, mas aceita servidores MCP também ao retomar). As ferramentas do Verbo não pedem licença à pessoa (nem no modo plano do Claude Code); as de outros servidores MCP continuam pedindo, como o modo de aprovação manda. Numa tarefa delegada, o pedido para sair do modo plano (`ExitPlanMode`) é recusado na hora, com o recado para responder direto: ninguém está olhando aquele chat para aprovar um plano.
- **A janela Testes** (o frasco no cabeçalho do projeto) mostra as vagas e as baterias, roda todas com o código da pasta do projeto, e lista as execuções (de quem pediu, a fila, a vaga, cada bateria e a saída), com cancelar.
- **A fila fica gravada** em `~/.verbo-ade/tests/<id>/`: `run.yaml` (a execução, com os resultados e o pedido de cancelar), `output.log` (a saída limpa, a que os agentes leem) e `output.ansi` (a mesma com as cores, para a interface). As duas só desta máquina: entram no `.gitignore` da pasta, como a dos chats. Todas as execuções ficam, sem limite; a janela mostra as 50 mais novas e traz mais sob pedido.
- **Quando o servidor sai**, a fila para de gravar e os comandos das vagas são parados: o que rodava continua gravado como rodando. **Quando ele sobe**, a fila se recupera: o que estava na fila continua nela, e o que rodava volta para a fila no mesmo lugar (a foto do código dele continua presa até ele acabar), depois de os containers que ele deixou na vaga caírem; o que tinha pedido para cancelar fica cancelado. Quem esperava o resultado (um agente na `run_tests`) pode pedir pelo id, na `test_run`.

## Onde um chat trabalha

O lugar é do chat, não do projeto: não há um "sandbox atual" que se troca. Num chat novo de um projeto, a caixa de mensagem tem o seletor **Onde trabalhar**:

- **Pasta do projeto** (o padrão): o chat trabalha na raiz; uma tarefa que ele delegar ganha a própria cópia.
- **Uma worktree que já existe**, pela branch (a de uma tarefa, a de outro chat): o chat trabalha nela, na branch em que a pasta está. Com o HEAD solto, não dá.
- **Nova worktree**: na primeira mensagem nasce uma como a de uma tarefa (branch `verbo/<a primeira linha>` saída da base). Nenhum sandbox é iniciado.

A escolha fica no `chat.md` (`worktree`) e não muda depois: a caixa de um chat aberto só mostra a branch (ou "Pasta do projeto"). Para outra função, abre-se outro chat. Um chat numa worktree sabe pelas instruções onde está, e as tarefas que ele delega usam a mesma.

## A cópia de trabalho de uma tarefa

Quando a pessoa delega uma tarefa num projeto (a ferramenta `delegate`, do chat dela), a tarefa ganha uma cópia de trabalho só dela, antes de o agente receber a mensagem:

- **Uma worktree numa branch nova**, `verbo/<o nome da tarefa>`, saída da branch base do projeto (sem base escolhida, da branch em que a raiz está). O nome é o `name` que quem delega dá à tarefa, pelo que ela entrega (ex.: `verbo/revogar-chaves-de-api`); sem ele, nada é criado e a delegação volta pedindo o nome. Se a branch já existe, ganha `-2`, `-3`… no fim. A pasta da worktree leva um sufixo aleatório e nunca se repete.
- **A base é sincronizada antes da delegação.** Se o projeto tem `origin`, o Verbo busca a branch base, envia os commits locais quando ela está à frente e atualiza a branch local por fast-forward quando ela está atrás. A worktree nasce no commit confirmado do `origin`. Divergência, falha no envio ou alterações locais que impedem a atualização bloqueiam a delegação e voltam como erro no chat. Alterações sem commit ficam na pasta da pessoa. Em repositórios sem remotos, a tarefa sai da base local.
- **Nasce só como worktree**: nada roda ao criar, nem o `setup`, e ela não aparece entre os sandboxes; o agente instala o que a tarefa precisar. Iniciada a aplicação nela (as portas, o `copy` e os composes só dela), passa a ser um sandbox de tipo `task`.
- **O chat do agente trabalha nela** (o `worktree` do `chat.md` vira o `cwd` do turno), e as instruções dele dizem onde ele está, a branch, que ele commita nela e que a cópia é limpa. Os agentes e as salas continuam os da `.verbo` da raiz (os que a pessoa vê, mesmo sem commit).
- **Quem trabalha na tarefa trabalha na mesma cópia**: os agentes que o agente chama recebem o mesmo `worktree`, e mandar mais uma mensagem à tarefa (`conversation`) continua nela. A `run_tests` de quem está numa tarefa testa o código da cópia.
- **A cópia precisa estar na branch da tarefa.** Com o HEAD solto ou noutra branch (um `git checkout <commit>` para comparar com a base, por exemplo), o `delegate` e a `continue_agent` recusam a mensagem, e os evals falham sem rodar, dizendo como voltar. Para comparar com outro commit sem mexer na cópia: `git worktree add --detach` noutra pasta.
- **Git no sandbox do Codex.** O `workspace-write` do Codex deixa o diretório git somente leitura. Numa worktree, o Verbo libera o que um commit escreve (`objects`, `refs` e `logs` do repositório e o diretório da worktree); `hooks/` e `config` continuam protegidos. Com `refs` gravável, um agente pode mover qualquer branch local. O que precisa escrever fora da cópia (o store do pnpm, os caches) só com `danger-full-access` no runtime do agente.
- **Os agentes sobem a aplicação da cópia** pelas ferramentas `sandbox_start` (sobe como a receita diz, com o `setup` na primeira vez, espera a porta `open` responder, por até `timeoutMinutes`, 15 sem ele, e devolve o endereço e cada serviço com a porta dele: os da receita pelo `name` da porta (sem ele, a variável) e os dos composes pelo serviço e a porta do container, e os containers dos composes ligados e desligados; com `wait: false`, só manda subir; com `services`, só esses serviços dos composes sobem, veja "Vários containers", e mudar a escolha com a aplicação no ar a para e sobe de novo; um nome que os composes não têm é recusado, com os que existem), `sandbox_status` (o estado, o endereço, as portas, os containers ligados e desligados e as últimas `lines` linhas da saída, 40 sem ele) e `sandbox_stop` (para a aplicação e os containers; a cópia e as portas ficam). É para testar à mão, pelo navegador ou por requisições: os testes automáticos vão pela `run_tests`. Elas aparecem em todo chat que trabalha na cópia de uma tarefa registrada. As três aceitam `path`: a raiz (ou uma pasta de dentro) de outra worktree do mesmo projeto, absoluta ou relativa à pasta do chat, em vez da pasta dele; caminho de outro repositório é recusado. A pasta subida assim fica anotada como do chat (`chat` no registro), e a seção lateral dele a mostra.
- **O chat da pessoa cria a worktree em que itera** pela ferramenta `create_worktree` (`name`): uma worktree numa branch nova `verbo/<nome>`, saída da base, como a de uma tarefa delegada, registrada com o chat que a criou. A pasta do chat continua a do projeto (o agente trabalha na worktree pelos caminhos absolutos e sobe a aplicação com `sandbox_start` e `path`); a seção lateral do chat aparece com ela, e quem o chat delegar depois trabalha nessa mesma cópia. Uma conversa tem uma só: pedir de novo devolve a mesma.
- **O agente dá o nome definitivo à branch** pela ferramenta `rename_branch` (com as do GitHub, numa tarefa com cópia): renomeia sem trocar de branch, no git, no registro do sandbox e no `worktree` de cada chat da tarefa (as instruções dos agentes passam a dizer o nome novo). Ela recusa um nome que já existe no GitHub (confere pela api, com a conta conectada) ou no repositório, a base da cópia, `main` e `master`. Depois, `push_branch` e `open_pull_request` mandam a branch com o nome novo.
- **Ler outras conversas do projeto**: todo chat num projeto tem a `read_conversation`, que lê o histórico de outra conversa dele (a da pessoa, a de um agente) em páginas, com as mensagens, as ferramentas e os resultados, os evals e os fins de turno com a hora. É como os avaliadores julgam uma execução depois que ela termina.
- **Sem cópia, sem tarefa**: se a cópia não nasce (a pasta não é um repositório, a raiz está sem branch e o projeto sem base), o agente não recebe a tarefa e o motivo volta ao chat que delegou. Fora de um projeto, a tarefa não ganha cópia.
- **Sai quando a pessoa apaga o sandbox** iniciado nela (sem trabalho a perder); a branch fica no repositório. Um chat cuja cópia foi apagada não tem mais onde trabalhar.

## Como um sandbox nasce, sobe e some

1. **Criar:** registra a pasta de quem chamou (a da pessoa: a pasta do projeto, ou a worktree em que ela trabalha; a de um agente: a cópia da tarefa, ou a pasta do projeto) como um sandbox, na branch em que ela está. Nada de `git worktree add` nem de branch nova. Uma pasta tem um sandbox só: pedir de novo sobe o mesmo. A pasta do `docker` dele (os composes reescritos, o shim) fica na pasta dos sandboxes (`sandboxes/<id>.docker`), nunca ao lado da pasta de quem chamou. Com receita, ele já sobe.
   - **Na pasta do projeto**, os arquivos de `copy` não são reescritos (são os `.env` de quem desenvolve): as variáveis deles, com as portas do sandbox no lugar, vão no ambiente da aplicação, que vale por cima do `.env` (o Nest, o Vite e os scripts leem o ambiente primeiro). Numa worktree, eles são copiados para ela, como antes.
   - A cópia de trabalho de uma tarefa (abaixo) e as vagas da fila de testes continuam sendo worktrees que o Verbo ADE cria: são os ambientes das tarefas e dos testes, não sandboxes da pessoa.
2. **Subir:** reserva as portas, copia os arquivos de `copy`, roda o `setup` (só na primeira vez da cópia), roda o `run` no próprio grupo de processos e espera a porta `open` responder (`localhost`, IPv4 ou IPv6). Estados: `preparing` → `starting` → `running`; `stopping` → `stopped`; `failed`, com o motivo (um passo ou a aplicação saiu com erro).
3. **Parar:** SIGTERM no grupo inteiro e SIGKILL depois de 10 s. A cópia e as portas continuam dele. Quando o servidor sai, as aplicações saem com ele.
4. **Apagar:** para, derruba os containers (com os volumes) e tira o registro e a pasta do `docker`; as portas voltam a ficar livres. A pasta de quem chamou fica como está. Só a cópia de uma tarefa (ou uma cópia antiga, de antes desta mudança, na pasta dos sandboxes) sai também do repositório (a worktree sai, a branch fica).

## Limpeza, limite e consumo

- **Limpeza de quem ninguém usa:** de minuto em minuto, o servidor apaga os sandboxes que estão há 1 hora sem uso, no ar ou não. Uso é subir, olhar o estado (`sandbox_status`, a espera do `sandbox_start`), abrir a janela do sandbox (a saída) ou pedir para subir; a lista e o medidor não contam. Sem uso desde que o servidor subiu conta a partir da subida dele. Um sandbox na pasta de quem chamou (a raiz do projeto, uma worktree da pessoa) sai inteiro, com containers, volumes, portas e registro, e a pasta fica. Numa cópia (a de uma tarefa de agente), sai só o ambiente: a aplicação para, os containers caem com os volumes, as portas voltam e a pasta do `docker` some; a worktree e o registro ficam, e a próxima subida roda o `setup` e o `seed` de novo, já que o banco foi junto. As vagas de testes, as cópias que nunca subiram e quem está no meio de uma troca (na fila, subindo, parando) ficam.
- **Limite por projeto, com fila:** quantos sandboxes de um projeto podem estar no ar ao mesmo tempo (preparando, subindo ou no ar) nesta máquina. Fica no `sandboxes.yaml` da pasta privada (`limits`, pela raiz do projeto), porque depende da máquina, e se escolhe na galeria do projeto, abaixo dos sandboxes ("No ar ao mesmo tempo": sem limite, ou de 1 a 8). Quem passa do limite fica `queued` (na fila), sem reservar portas, e sobe sozinho, na ordem de chegada, quando um sandbox do projeto para ou cai, ou quando o limite aumenta. Parar um da fila só o tira dela. O `sandbox_start` espera na fila como espera a subida, e avisa o agente de que está nela. As vagas da fila de testes não contam: elas têm o `parallel` da receita.
- **Medidor de consumo:** a CPU e a memória de cada sandbox: a aplicação (o grupo de processos do comando dela, pelo `/proc` do Linux, com a CPU desde a leitura anterior) somada aos containers no ar dos projetos de compose dele (`docker stats`). As leituras vêm por núcleo (100% de cada um, e uma aplicação que usa dois núcleos daria 200%), então o servidor divide pelos núcleos da máquina: a CPU é a parte da máquina inteira, de 0 a 100%. A memória vai com a total da máquina. A interface lê a cada 5 segundos (`sandboxes:usage`) e mostra duas barras em pé, sem texto: a da CPU e a da memória, cada uma na sua cor; passar o mouse mostra os números numa dica. Elas aparecem na galeria do projeto (em cada cartão e a soma dos que estão no ar), na seção lateral do chat e na janela do sandbox. Nada é gravado, e ler não conta como uso.
- **Containers na seção do chat:** aberta a linha de um sandbox na seção lateral, vem uma lista só: primeiro as portas da aplicação, depois cada serviço dos composes da receita numa linha (`sandboxes:containers`, relido a cada 5 segundos), com as portas dele lado a lado (um serviço de várias portas continua numa linha só). À esquerda, a caixa de subir na próxima vez; à direita, com o sandbox de pé e o serviço no ar, o botão de parar só ele (`sandboxes:halt`, um `docker compose stop` do serviço, com a aplicação e os outros de pé). Sandbox parado não mostra nada no ar nem botão de parar. Marcar ou desmarcar grava a escolha da próxima subida (`sandboxes:select`, a mesma `services` do registro) e não liga nem desliga nada agora: um desmarcado no ar continua no ar até alguém pará-lo. Um desmarcado de que um marcado depende aparece como "dependência", porque sobe junto. Marcar todos é o mesmo que não escolher (todos, inclusive os que a receita ganhar depois). As partes da aplicação também têm caixa quando a receita diz como subir cada uma: uma porta com `run` próprio (`ports[].run`, como `pnpm --filter @app/front dev`) sobe só se estiver marcada (`sandboxes:select` com `apps`, gravado em `apps` no registro), junto com o `run` geral, se a receita tiver um; o Verbo roda tudo numa linha do shell (`(run) & (front) & wait`), e parar derruba o grupo inteiro. Sem `run` geral, pelo menos uma precisa ficar marcada. A porta que diz que subiu é a `open`, se a parte dela sobe; senão, a primeira marcada. Uma porta sem `run` próprio não tem caixa: ela vem do `run` geral.
- **O mesmo para os agentes:** `sandbox_select_services` (`services`, ou `allServices: true`; `apps`, pela variável da porta, ou `allApps: true`) grava a escolha da próxima subida sem ligar nem desligar nada (o que não vier fica como está), e `sandbox_stop_services` (`services`) para só esses containers. As duas aceitam `path`, como as outras, e devolvem cada serviço, no ar ou parado, e se sobe na próxima. Já `sandbox_start` com `services` troca a escolha e, com a aplicação no ar, a sobe de novo.

## Portas sem disputa

O que o sandbox do Verbum fazia e dava concorrência: escolher uma porta "livre" abrindo e fechando um socket (`listen(0)`) e só depois anotá-la, com registros separados que não se enxergavam; outro sandbox subindo no meio pegava a mesma porta. Aqui:

- **Uma reserva só, no servidor:** as portas de cada sandbox ficam no registro dele (`sandboxes.yaml`), da criação até ele ser apagado, rodando ou não. Nenhum outro sandbox recebe uma porta reservada.
- **Uma fila:** cada pedido de portas espera o anterior; conferir as portas e gravá-las no registro acontecem na mesma vez da fila. Dois sandboxes subindo juntos nunca escolhem a mesma porta.
- **Uma faixa própria (20000–31999):** abaixo das portas efêmeras do sistema (32768+ no Linux, 49152+ no macOS e no Windows), então o sistema não entrega uma delas a outro programa que pede "qualquer porta".
- **Conferida em todo endereço:** uma porta só é livre se abre em `0.0.0.0`, `127.0.0.1`, `::` e `::1` (o Vite no `localhost` só em IPv6 conta como ocupado).
- **Estável:** subir de novo volta às mesmas portas; só uma que outro programa pegou nesse meio-tempo é trocada. Uma porta ocupada por um container do próprio sandbox (que ficou de pé quando a aplicação caiu) continua dele: o compose reaproveita o container (`--no-recreate`), e trocar a porta deixaria os `.env` apontando para onde nada escuta.
- **Todas as portas são do sandbox:** não há porta fixa compartilhada; os `.env` copiados (também os das subpastas) e as variáveis derivadas recebem as portas do sandbox.

## O que ainda não faz

- Scripts que chamam o docker pelo caminho absoluto (`/usr/bin/docker compose`) passam por fora do `docker` do sandbox.
- Um mesmo número de porta publicado em dois composes vira a porta do sandbox do primeiro, nos valores.
- Rodar o `setup` de novo quando o lockfile muda (hoje ele roda só na primeira subida da cópia).
- Buscar as branches remotas (`git fetch`): a lista é a das referências que o repositório já tem.
- A saída e o estado ficam só na memória do servidor: depois de reiniciá-lo, todo sandbox começa parado (a cópia, a branch e as portas continuam).
