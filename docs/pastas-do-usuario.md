# Pastas do usuário

O Verbo ADE guarda tudo em arquivos (YAML, JSON, JSONL e Markdown), nunca num banco: o usuário pode ler, editar e versionar o que é dele, e não depende de infraestrutura nenhuma. São duas pastas, separadas de propósito.

## `~/.verbo-ade/` — configuração (pode ser versionada)

Só o que pode ir para um repositório git (o `git init` fica a cargo do usuário). Nenhuma credencial mora aqui: os schemas são estritos e recusam qualquer chave que não conhecem.

```
~/.verbo-ade/
  config/              as preferências, um arquivo por área
    appearance.yaml    tema, fonte e idioma (version: 1); opcional
  agents/<slug>/       uma pasta por agente (o slug é o codinome)
    agent.md           a configuração e o prompt de sistema
    memories/          as memórias do agente (por enquanto, só a pasta)
    evals/             os scripts dos evals do agente
  rooms/<slug>/        uma pasta por sala (o slug vem do nome)
    room.md            os agentes, o líder, o fluxo entre eles e a missão
  chats/<id>/          uma pasta por chat independente (o id é a data e um sufixo)
    chat.md            o título, o runtime (provedor, modelo, esforço, permissões) e a sessão
    messages.jsonl     o histórico: um evento por linha, só de acréscimo
    attachments/       as imagens (as enviadas e as que o assistente trouxe)
    outputs/           a saída inteira de cada comando (só nesta máquina, ignorada pelo git)
  .git/ .gitignore     permitidos, para quem versionar a pasta
```

Sem `config/appearance.yaml`, vale a aparência padrão: tema Verbo Dark, fonte Geist (embutida no app) e interface em inglês. Cada troca feita em Configurações → Aparência grava o arquivo inteiro:

```yaml
version: 1
theme: verbo-dark # o id de um dos temas do app (verbo-dark, verbo-light, tomorrow-night…)
font: Fira Sans # uma família instalada no sistema; sem ela, a Geist
language: pt # en | pt
```

Um agente é uma pasta. O `agent.md` dela é um Markdown com frontmatter: o frontmatter diz quem ele é (o nome, o codinome, o ícone) e como ele roda, o corpo é o prompt de sistema. A pasta `memories/` nasce junto com o agente, vazia, e apagar o agente apaga a pasta inteira.

O codinome é um nome de estrela do catálogo da IAU (`src/shared/schemas/star.schema.ts`), sorteado entre os que nenhum agente usa; sem nome, o agente usa o codinome. O ícone é um dos do [Lucide](https://lucide.dev/icons), pelo nome em kebab-case, e vai com a cor: parado, o agente mostra o ícone; trabalhando ou esperando a pessoa, os olhos. Um agente antigo, com `shape:` no lugar de `icon:`, é lido com o ícone mais parecido com a forma da estrela dele.

```markdown
---
name: Revisor
description: Revisa pull requests
codename: Vega
avatar:
  icon: git-pull-request # um nome do Lucide (bot, bug, rocket, book-open…)
  color: cyan # red | coral | orange | amber | yellow | lime | green | mint | teal | cyan | sky | blue | indigo | violet | pink | rose
runtime:
  provider: claude-code
  model: claude-opus-5-5
  effort: high # low | medium | high | xhigh | max
  permissionMode: plan # default | acceptEdits | plan | dontAsk | auto | bypassPermissions
  allowedTools: []
  disallowedTools: []
---

Você revisa pull requests com atenção a…
```

```yaml
runtime:
  provider: codex
  model: gpt-5.5
  reasoningEffort: high # minimal | low | medium | high | xhigh | max
  approvalPolicy: on-request # untrusted | on-failure | on-request | never
  sandbox: workspace-write # read-only | workspace-write | danger-full-access
```

As permissões ficam no `runtime`, na forma que cada provedor aceita: no Claude Code, `permissionMode` (o `PermissionMode` do SDK) e as listas `allowedTools`/`disallowedTools` com os nomes das ferramentas (`Read`, `Bash`…); no Codex, `approvalPolicy`, `sandbox`, `networkAccess` (o `networkAccessEnabled`) e `webSearch` (o `webSearchMode`: `disabled`, `cached` ou `live`), os dois últimos opcionais.

As ferramentas de comandos em background (`background_start`, `background_output`, `background_stop`; veja "Comandos em background", adiante) vão a todo chat que roda shell sem perguntar: nos níveis `auto` e `full` de autonomia dos dois provedores (no Claude Code, `permissionMode` `auto`, `dontAsk` ou `bypassPermissions`; no Codex, `approvalPolicy: never` com `workspace-write` ou `danger-full-access`), sem a ferramenta de shell entre as recusadas. Atenção no Codex em `auto` (`workspace-write`): o comando em background roda pelo servidor do Verbo ADE, fora do sandbox do Codex, sem a restrição de escrita e de rede dele.

Os **evals** são verificações determinísticas que dizem que o trabalho do agente terminou, versionadas com ele: a lista fica no frontmatter (`evals`, na ordem em que rodam, e `attempts`, as rodadas de trabalho: de 1 a 10, 3 sem ele), e os scripts, na pasta `evals/` do agente.

```yaml
evals:
  - name: Lint
    script: evals/lint.sh # um arquivo da pasta evals/ do agente
    timeout: 5 # em minutos; 10 sem ele (até 180)
  - name: Unitários
    suite: unit # uma bateria do .verbo/sandbox.yaml do projeto
attempts: 3
requestApproval: true # pede à pessoa a aprovação de itens (request_approval) também como tarefa delegada num projeto; ausente ou false, não pede
```

- **Quando rodam:** quando o agente termina bem o turno de uma tarefa (recebida pela `delegate` ou retomada pela `continue_agent`), num projeto. Fora de um projeto, ou num turno que falhou, não rodam.
- **Um script** roda na pasta em que o agente trabalha (a cópia de trabalho da tarefa, senão a raiz do projeto), pelo interpretador do shebang dele (`#!/usr/bin/env node`), ou pelo `sh` sem shebang; não precisa ser executável. Ele passa só com código 0, é parado se passar do tempo, e não recebe as credenciais do servidor (`VERBO_*`, `ANTHROPIC_*`, `CLAUDE*`, `OPENAI_*`, `CODEX_*`, `GH_*`, `GITHUB_*`, `GIT_*`).
- **Uma bateria** roda na fila de testes do projeto, numa vaga isolada, com a foto da pasta do agente como está (o que ainda não foi commitado também); as baterias de uma rodada vão juntas, numa execução só, depois dos scripts.
- **Todos rodam**, para uma falha aparecer junto com as outras. A rodada fica no histórico do chat do agente (o evento `evals`, com a saída de cada um), e a conversa a mostra.
- **Se algum falha**, o agente recebe a saída dos que falharam (as últimas linhas) e trabalha de novo, até as rodadas acabarem. Quem delegou recebe a última resposta do agente com o que os evals disseram; ela só conta como bem-sucedida quando eles passam.
- O agente sabe dos evals: as instruções da tarefa listam cada um e quantas rodadas ele tem.
- **Aprovações da pessoa por branch.** Um eval pode apontar itens que só uma pessoa decide (na política de diff de um projeto, os de "Precisa de uma pessoa"). O chat da pessoa num projeto e a tarefa delegada de um agente do projeto com `requestApproval: true` no frontmatter (a opção **Pedir aprovação também como tarefa delegada**, nas configurações do agente) têm a ferramenta `request_approval`; as outras tarefas delegadas não, e os subagentes nunca, mesmo de um agente com a opção. O pedido do delegado aparece no chat dele, e a marca sobe para a conversa de quem delegou. A ferramenta recebe `items` (cada um como o eval o escreve), `branch` (sem ela, a da cópia do chat) e `reason`: os itens aparecem no lugar da caixa de mensagem, todos marcados, e só o que a pessoa deixar marcado e confirmar com **Aprovar** fica aprovado (**Negar** não aprova nada). O agente pede, mas não tem como se aprovar. A aprovação é da pessoa (o `user.name` do git do projeto, em kebab-case), para a branch do projeto, sobre aqueles itens, com quando e em qual chat; fica em `approvals.json` da pasta privada, fora do git e do código da branch. Ela vale só para os itens iguais: um item novo precisa de outro pedido.
  - **Nos evals e nas baterias** da branch, a variável `VERBO_APPROVALS` traz o caminho de um JSON com o projeto, a branch, os itens aprovados (`items`) e cada aprovação (`approvals`). É uma cópia refeita antes de cada execução: mexer nela não aprova nada. Sem aprovação na branch, a variável não vai. Cabe ao eval comparar os itens que aponta com os aprovados e mostrar os aprovados à parte, sem reprovar por eles.
  - **Os agentes que trabalham na branch** (uma tarefa numa cópia de trabalho dela) recebem as aprovações ao fim das instruções, como autorização formal da pessoa para aqueles itens.
- **Na janela do agente**, a seção Evals lista os evals, escolhe as rodadas, adiciona um script (com o texto) ou uma bateria, edita cada script e salva o `agent.md` com a pasta `evals/` (`agents:save` com `scripts`: a pasta passa a ter exatamente os arquivos que algum eval usa). Um eval que aponta para um script que não existe é recusado.

Uma sala junta agentes para trabalharem juntos. O `room.md` dela tem, no frontmatter, os agentes (`members`, pelo slug), quem lidera (`lead`, o agente que recebe a tarefa da sala) e o fluxo (`links`): `call` diz que um agente pode chamar outro para fazer uma parte do trabalho, `report` diz que ele manda relatos do que fez a outro. O corpo é a missão da sala. Por enquanto a sala é só a definição: ninguém roda ainda.

```markdown
---
name: Revisão de PRs
description: ''
lead: vega
members: [vega, sirius, altair]
links:
  - { from: vega, to: sirius, kind: call }
  - { from: sirius, to: vega, kind: report }
---

Revisar cada PR aberto: a Vega distribui, o Sirius testa e reporta.
```

Gravar uma sala confere que ela fecha: os agentes existem e não se repetem, o líder está na sala, e cada ligação vai de um agente da sala para outro (nunca para si mesmo), sem repetir. Apagar uma sala apaga só a pasta dela; os agentes ficam.

O agente diz o provedor, mas não a conta: a conta é uma escolha de cada máquina (abaixo), e o arquivo continua portátil.

## `<projeto>/.verbo/` — o ambiente de um projeto (versionado com ele)

Um repositório git com a pasta `.verbo` é um ambiente do Verbo ADE, como o `.vscode` é do VS Code: os agentes e as salas dele vão para o git junto com o código, e quem clonar o repositório trabalha com os mesmos. Os projetos se abrem como **contextos**: pelo **+** da faixa de contextos, ao lado da marca, na barra de título (“Novo contexto”, pelo diálogo de pasta do sistema), ou, na pasta pessoal, pelo terceiro botão do topo da barra lateral; abrir uma pasta abre a raiz do repositório que a contém e, se a `.verbo` não existe, cria só o `verbo.yaml`. A lista dos abertos é desta máquina (`projects.yaml`, na pasta privada); fechar um projeto só o tira da lista. Embaixo do topo, um grupo para a pasta pessoal e um para cada projeto aberto, cada um com os próprios chats e um “+” que começa um chat ali na hora; os agentes e as salas de um espaço ficam na galeria dele (o ícone de grade no cabeçalho do grupo), onde também se criam novos.

```
<projeto>/.verbo/
  verbo.yaml                 version: 1, o nome do ambiente, a branch base (base), de onde os sandboxes saem, e as pastas do contexto (folders) ou o principal dele (context)
  sandbox.yaml               como a aplicação sobe num sandbox (veja sandboxes.md)
  agents/<slug>/agent.md     o mesmo formato de ~/.verbo-ade/agents (o runtime é o padrão do projeto)
  rooms/<slug>/room.md       o mesmo formato de ~/.verbo-ade/rooms, só com agentes do projeto
  triggers/<slug>.yaml       os gatilhos: um cron que chama um agente do projeto (veja automacoes.md)
  commands.yaml              a fila de comandos dos agentes: o que espera a vez e quantos rodam juntos (abaixo)
  people/<pessoa>.yaml       como cada agente roda para cada pessoa, com que conta e os gatilhos que ela ligou (um arquivo por pessoa)
```

### Um projeto como contexto de várias pastas

Um projeto pode agrupar outros repositórios: ele vira um **contexto**, uma junção da interface para dividir os agentes entre eles sem trocar de projeto no topo nem duplicar a estrutura. O contexto divide os agentes, não as alterações: cada chat trabalha num repositório só. A estrutura (agentes, salas, gatilhos e pessoas) fica num repositório, o **principal**, que é o projeto aberto; os outros são as **pastas do contexto**, listadas no `verbo.yaml` dele pelo `origin` de cada uma (versionado: o time inteiro tem a mesma lista). Onde cada pasta está é de cada máquina: fica no `projects.yaml` privado (`clones`, pela chave do `origin`, `host/caminho`). Um clone ao lado do principal, com o nome do repositório e o mesmo `origin`, é achado sozinho; os outros a pessoa indica.

```yaml
version: 1
name: Loja
base: main
folders: # as outras pastas do contexto, pelo origin
  - remote: git@github.com:ana/api.git
    name: api
```

A faixa de contextos da barra de título tem uma aba por contexto: a **Pessoal**, fixa e primeira, e uma por projeto aberto, na ordem em que foram abertos; um projeto aberto que é pasta de outro contexto não tem aba própria (está dentro daquele): abri-lo pelo **+** leva ao contexto do principal dele. Trocar de contexto é tocar na aba dele. Cada contexto tem a sua mesa de janelas, isolada: o que se abre a partir de um chat (o chat, o sandbox, os testes, o navegador, as automações) é do contexto do chat, inclusive o que é de um sandbox (worktree) de uma pasta dele; trocar de aba esconde a mesa do outro (que continua como estava, com o texto e as imagens não enviados de cada chat) e mostra a deste, e nada de outro contexto abre na mesa atual. Um chat de outro contexto que pede uma aprovação, faz uma pergunta, termina sem ser visto ou usa o navegador só põe um sinal na aba do contexto dele. A disposição de cada mesa (as janelas, as abas, os tamanhos e a maximizada) fica neste aparelho (`localStorage`, chave `verbo-ade.desks`, como o contexto escolhido fica em `verbo-ade.place`) e volta ao reabrir o app (cada mesa é lida à parte: uma que não se lê começa nas boas-vindas, sem levar as outras); o que não existe mais (um chat apagado, um sandbox removido, um contexto fechado, que leva junto o que o navegador lembrava dele) sai só quando a lista dele chega, e um projeto que por um momento não se descreve não é fechado: a mesa dele fica. As criações de agente e de sala não voltam. O **modo foco**, ligado nas Configurações → Aparência, mostra um chat por vez na área inteira, em todos os contextos: só uma janela aparece (a maximizada, senão a em uso), abrir algo vira aba dela, a faixa de abas dela mostra as de todas as janelas da mesa, e nada divide a tela nem se arrasta. A escolha é deste aparelho (`localStorage`, chave `verbo-ade.focus-mode`, `on` ligado) e não mexe na disposição salva: as outras janelas ficam montadas e escondidas (trocar de aba ou de janela no modo guarda o texto não enviado e a rolagem de cada uma), e desligar devolve as colunas, as janelas e os tamanhos como estavam, e a maximizada, se a pessoa não trocou no modo para uma janela que ela escondia (isso a desfaz, como fora do modo). Num contexto, o terceiro botão do topo da barra lateral (“Nova pasta”) junta outra pasta a ele, que ganha a seção dela na barra. As pastas também aparecem nas **Configurações do projeto** (adicionar, indicar onde está, tirar do contexto, com a confirmação na própria linha). Na barra lateral, um projeto com pastas achadas nesta máquina divide as conversas por pasta (a do principal primeiro), cada uma com os chats que trabalham nela e nos sandboxes dela, e com o botão **+** de começar uma conversa ali; a busca passa por todas. O chat novo trabalha na pasta escolhida (o `project` do `chat.md` é a raiz dela): o `cwd` do turno, as worktrees das tarefas, os sandboxes e a receita deles (`sandbox.yaml`, com as pastas e as portas mapeadas no Docker), a branch base e a fila de comandos saem do repositório dela, sem acesso às outras pastas. Só os agentes, as salas, os gatilhos e o arquivo da pessoa vêm do principal: quem lê a estrutura de uma pasta do contexto (ou de um sandbox dela) a acha na `.verbo` do principal que a lista. Isso vale mesmo quando a pasta também está aberta como projeto (para mexer no sandbox ou na base dela). Juntar uma pasta sem `verbo.yaml` cria um, só com o nome (é ele que marca o repositório como do Verbo); uma worktree ou cópia de sandbox não pode ser indicada como o clone de uma pasta, nem virar o principal. A galeria do projeto mostra também os sandboxes e as conversas arquivadas das pastas.

**Trocar o principal.** Qualquer pasta achada nesta máquina pode virar o principal (“Tornar principal”, com a confirmação na própria linha), desde que a `.verbo` dela não tenha nada do Verbo além de um `verbo.yaml` só com o nome: nem agentes, salas, gatilhos ou pessoas, nem `sandbox.yaml`, `commands.yaml` ou branch base (uma pasta vazia não conta). Nada se perde no caminho: os agentes, as salas, os gatilhos e as pessoas são **copiados** para ela, fiéis ao original (as permissões, os links, as pastas vazias), com os gatilhos **desligados para todas as pessoas** (a lista `triggers` sai de cada arquivo em `people/`; cada pessoa liga de novo os que quiser, já que uma automação pensada para um repositório não deve disparar sozinha em outro); o `verbo.yaml` dela ganha o nome do contexto e a lista (com o principal antigo no lugar dela), e o do antigo passa a apontar para ela (`context: <origin>`). Só depois disso a cópia sai do antigo. Se a cópia ou um dos manifestos falha, a nova volta a ser como era (sem a cópia, com o `verbo.yaml` de antes) e o antigo fica intacto. O `sandbox.yaml`, o `commands.yaml` e a branch base do antigo ficam nele. Nada é commitado: os dois repositórios ficam com as mudanças para a pessoa commitar, e o projeto aberto aqui passa a ser o novo principal. As conversas do principal antigo continuam nele, agora como pasta do contexto. Quem abre o principal antigo depois vê, nas configurações, de que contexto ele é pasta e o botão de abrir o principal. Assim um time pode deixar a estrutura num repositório só para ela.

O `agent.md` diz quem o agente é e traz um runtime padrão. Cada pessoa pode rodar o agente de outro jeito (outro provedor, modelo, esforço ou permissões) sem tocar no `agent.md` nem duplicar o agente: a escolha fica no arquivo dela em `people/`, versionado também. A pessoa é o `user.name` do git no projeto, em kebab-case (`João Paulo` → `people/joao-paulo.yaml`); sem `user.name`, ela roda os padrões e não tem como trocar.

```yaml
version: 1
runtimes:
  vega: # o slug do agente
    provider: codex
    model: gpt-6.2-sol
    reasoningEffort: high
    approvalPolicy: on-request
    sandbox: workspace-write
accounts: # só quando a pessoa escolheu alguma
  vega: codex-trabalho # o id da conta (de connections.yaml)
triggers: [revisao-diaria] # os gatilhos ligados para a pessoa (só quando há algum)
```

Qual runtime vale num chat do projeto: o da pessoa em `people/`, senão o padrão do `agent.md`. A janela do agente mostra os dois (“Como você roda”), troca o da pessoa ou volta ao padrão, e avisa quando não há conta conectada do provedor com que o agente roda para ela.

Qual conta vale num projeto: a que a pessoa escolheu para o agente em `accounts`, se ela existe nesta máquina e é do provedor com que o agente roda para ela; senão, a única conta desse provedor. **Com mais de uma conta do provedor e nenhuma escolhida, o agente fica pendente**: a galeria mostra “Pendente: escolha a conta” no lugar do codinome, a janela do agente avisa, e um chat com ele (ou uma tarefa delegada a ele) é recusado com o erro `account-pending` até a pessoa escolher. A escolha fica em **Configurações do projeto** (botão direito no projeto, na barra), junto da branch base: cada agente com o provedor e um seletor das contas dele (`projects:pick`). Trocar o provedor de um agente invalida a escolha antiga (a conta não é mais do provedor), e ele volta a ficar pendente se houver mais de uma. Fora de um projeto nada muda: vale a ligação da máquina (`bindings.yaml`) e, sem ela, a primeira conta do provedor.

Um agente que se perdeu não precisa recomeçar: a ferramenta `continue_agent` (ao lado da `delegate`) retoma a conversa de um agente que parou, no meio de um turno, com erro ou com a tarefa pela metade, na mesma sessão do provedor e na mesma cópia de trabalho. Ela lista as conversas dos agentes que o chat alcança (os mesmos da `delegate`), no mesmo lugar, das mais novas para as mais antigas, cada uma com o pé em que está; a que está rodando agora não é retomada. As arquivadas não aparecem na lista nem são retomadas, e a `delegate` e a `run_subagents` com a `conversation` de uma arquivada são recusadas: só desarquivar (a pessoa, pela interface) a reabre. Como na `delegate`, o chat da pessoa segue sem esperar, e um agente com uma tarefa delegada espera a resposta.

Para dividir o próprio trabalho, um chat (da pessoa ou de um agente) tem a ferramenta `run_subagents`: ela passa de 1 a 4 partes a **subagentes**, que rodam ao mesmo tempo, e espera a resposta de todos. Cada parte diz o rótulo, a tarefa completa e, se quiser, o provedor, o modelo (um do catálogo do provedor), o esforço e a conta, entre as contas conectadas nesta máquina; o que a parte não diz é como o chat que chama roda. Um subagente é um chat do Verbo ADE como os outros, com `subagent` (quem chamou e o rótulo) no `chat.md`: roda no servidor, na mesma pasta de quem chama (a cópia de trabalho dele, ou a worktree que ele criou para iterar), com permissões equivalentes às dele noutro provedor, nunca mais livres. Por rodar no servidor, ele não some quando o turno de quem chama acaba, e para junto quando esse turno é interrompido. A conversa dele aparece dentro da de quem chamou (como os agentes de uma sala), não na barra; ele não delega, não retoma agentes nem chama subagentes. Para mandar mais uma mensagem a um subagente, a chamada passa o `conversation` dele. Os subagentes próprios do Claude Code (a ferramenta `Agent`) ficam desligados fora das salas, porque os que rodam em segundo plano morrem com o turno sem ninguém saber. Pelo mesmo motivo, o background nativo dos harnesses fica desligado, para haver um caminho só (os comandos em background do servidor): no Claude Code, um `Bash` com `run_in_background` é recusado com a indicação do `background_start`, e o `TaskStop` sai fora das salas (o líder de uma sala continua com o `Agent`, inclusive em segundo plano); no Codex, os terminais em background próprios (o `unified_exec`) ficam desligados na thread.

**A fila de comandos** (`commands.yaml`, opcional) põe os comandos de shell dos agentes do projeto na vez deles, para os pesados não rodarem uns em cima dos outros na mesma máquina. É outra fila, separada da dos testes. Cada padrão é um trecho do comando, com `*` valendo qualquer coisa; um comando que casa com algum espera uma vaga, e os outros rodam na hora. Sem o arquivo, nada espera.

```yaml
concurrency: 1 # quantos comandos da fila rodam ao mesmo tempo no projeto (1 a 64)
queued: # os padrões dos comandos que esperam a vez
  - pnpm test*
  - vitest
```

Com o limite de comandos da máquina (Configurações → Máquina, no `machine.yaml` da pasta privada), um comando da fila só roda quando a fila do projeto tem vaga e os comandos rodando em todas as filas ainda não chegaram nele. Quando um sai, a vaga vai ao mais antigo que espera entre todos os projetos (na ordem de chegada), cuja fila tem vaga; aumentar ou limpar o limite acorda quem espera, e diminuir não para nada. Um projeto sem `commands.yaml` continua sem fila e não ocupa vaga da máquina. Quem espera só pela máquina aparece na fila com a marca "máquina" (`waitsFor`), e cada troca do motivo avisa a fila do projeto dele.

Vale para todo harness pelo mesmo contrato: o turno recebe a fila (`Turn.commands`: `before` antes de rodar, `after` no fim) e cada adapter a liga do jeito do seu harness — o do Claude Code pelos hooks `PreToolUse`/`PostToolUse` do SDK, o do Codex por hooks `mcp_tool` no `hooks.json` da conta, que chamam ferramentas escondidas do servidor MCP do Verbo. A configuração é relida a cada comando, e o que um turno ainda segura sai quando ele acaba. Na interface, o botão de ampulheta no cabeçalho do projeto abre a fila (a configuração e, ao vivo, o que roda e o que espera), e uma linha embaixo do projeto aparece enquanto há comandos nela.

**Comandos em background**: um agente deixa um comando longo rodando (um dev server, um watcher, um build) pela ferramenta `background_start` do servidor MCP do Verbo, segue o turno e depois lê o que ele escreveu (`background_output`, só o que chegou desde a última leitura; com `all`, tudo o que está guardado) ou o para (`background_stop`). Vale igual no Claude Code e no Codex: quem roda o comando é o servidor, na pasta do chat (ou noutra worktree do mesmo projeto, em `path`), com o ambiente do servidor, sem prazo e no grupo de processos dele, pelo mesmo supervisor dos sandboxes. Ele fica fora da fila de comandos: um comando que casa com o `commands.yaml` não espera nem ocupa vaga, e não aparece na fila nem no limite de comandos da máquina. Tem o limite próprio da máquina (`background` no `machine.yaml`, de 1 a 32, 8 sem a chave; Configurações → Máquina), somando todos os chats e projetos: no limite, o `background_start` falha com o motivo, e mudar o limite não para o que já roda. A saída guardada é a das últimas 1000 linhas (stdout e stderr juntos, sem as cores, cada linha cortada em 2000 caracteres), e cada agente só lê e para os comandos da própria conversa.

O comando sobrevive ao fim do turno, a um turno interrompido e à queda do harness; morre (o grupo inteiro) quando o chat que o iniciou é arquivado (com a tarefa inteira) ou apagado, e quando o servidor para. O de um subagente morre com quem o chamou: arquivar a tarefa para também os comandos dos subagentes que os chats dela chamaram, em qualquer nível, e apagar um chat para os dos subagentes dele. Os terminados ficam legíveis até lá (a máquina guarda os 50 mais recentes). Nada vai para `~/.verbo-ade`: a lista é só da memória do servidor, e ao subir ela começa vazia (os grupos que sobraram de uma queda são colhidos pelo supervisor). Na conversa, a chamada do `background_start` vira um bloco com o comando, a máquina, o chat de origem e como ele está (rodando, terminado com o código, encerrado por um sinal, parado pela pessoa ou pelo agente, ou fora desta máquina depois que o servidor reiniciou), com o botão de parar enquanto ele roda.

Os chats de um projeto ficam em `~/.verbo-ade/chats`, como os outros (o histórico é de cada pessoa, não do repositório), com a raiz do projeto no `project` do `chat.md`. Eles trabalham na pasta do projeto (o `cwd` do turno), e os agentes e as salas que eles chamam ou a quem delegam são os da `.verbo`; uma tarefa delegada fica no mesmo projeto. A tarefa que a pessoa delega ganha uma **cópia de trabalho** só dela (o `worktree` do `chat.md`): uma worktree numa branch nova `verbo/<nome>-<sufixo>`, saída da branch base do projeto, onde o agente trabalha e commita; os agentes que ele chama trabalham na mesma cópia (veja [sandboxes.md](sandboxes.md#a-cópia-de-trabalho-de-uma-tarefa)). A barra lateral mostra só os chats do ambiente escolhido, e o chat da tarefa continua no projeto, com a branch embaixo do nome do agente.

## Chats

Um chat é uma conversa direta com um provedor, sem agente. A pasta dele é o histórico: o app não guarda a conversa em nenhum outro lugar, e a tela lê o `messages.jsonl` enquanto o turno roda.

```markdown
---
title: Liste os arquivos da pasta
runtime: # o mesmo runtime do agent.md: provedor, modelo, esforço e permissões
  provider: codex
  model: gpt-6.2-sol
  reasoningEffort: high
  approvalPolicy: on-request
  sandbox: workspace-write
  networkAccess: false
  webSearch: disabled
createdAt: 2026-11-26T12:00:00.000Z
project: /home/ana/loja # num projeto, a raiz dele: o chat trabalha ali
worktree: # numa tarefa delegada num projeto, a cópia de trabalho dela: o chat trabalha nela, no lugar da raiz
  path: /home/ana/.config/Verbo ADE/sandboxes/busca-por-cep-a1b2c3
  branch: verbo/busca-por-cep-t9x8y7
  from: main
session: 019a… # a sessão do provedor (o session_id do Claude Code, a thread do Codex), gravada assim que ele a informa, para continuar a conversa
---
```

Cada linha do `messages.jsonl` é um evento, igual para qualquer provedor: cada um só traduz o que o SDK dele manda para estes eventos, e quem grava é sempre o chat (o `RecordService`). Um provedor novo só precisa do tradutor.

```jsonl
{"type":"user","at":"…","text":"Liste os arquivos","images":["attachments/3fa1c2d0.png"]}
{"type":"reasoning","text":"…","at":"…"}
{"type":"tool","call":"item_1","name":"command","input":"ls","at":"…"}
{"type":"result","call":"item_1","ok":true,"summary":"a.txt","at":"…","output":"outputs/9b2e-item_1.log"}
{"type":"text","text":"Há dois arquivos.","at":"…"}
{"type":"image","at":"…","path":"attachments/77c0aa01.webp"}
{"type":"error","at":"…","message":"…"}
{"type":"resume","at":"…"}
{"type":"end","at":"…","ok":true}
```

O resultado de uma ferramenta guarda só um resumo (a primeira linha); a saída inteira vai para `outputs/`, que cresce rápido e por isso não é versionada. A cada mensagem, antes de gravar qualquer coisa, o app garante que o `.gitignore` da raiz tenha a linha abaixo, sem tocar no resto do arquivo:

```gitignore
# Verbo ADE: a saída dos comandos dos chats fica só nesta máquina
chats/*/outputs/

# Verbo ADE: a saída das execuções de testes fica só nesta máquina
tests/*/output.log
```

As execuções da fila de testes ficam em `tests/<id>/` (`run.yaml` e `output.log`), ao lado dos chats; veja [sandboxes.md](sandboxes.md).

Uma linha do histórico que não vale (editada à mão, cortada) aparece como um erro no lugar dela, sem esconder as outras. Apagar um chat apaga a pasta inteira.

Ao começar um chat, a tela usa os mesmos seletores da criação de um agente: o modelo (com a barra dos provedores, e o provedor vem dele), o esforço que esse modelo aceita, a conta (só as do provedor do modelo) e as permissões na forma do provedor. Tudo vai para o `runtime` do `chat.md`, e cada turno passa ao SDK exatamente isso: no Claude Code, `model`, `effort`, `permissionMode` (com `bypassPermissions`, também o `allowDangerouslySkipPermissions` que o SDK exige), `allowedTools` e `disallowedTools`; no Codex, `model`, `modelReasoningEffort`, `approvalPolicy`, `sandboxMode`, `networkAccessEnabled` e `webSearchMode`. O chat roda na pasta de trabalho da conta (`connections/<id>/workspace`). Ele ainda não mostra pedidos de aprovação: o que o modo escolhido mandaria perguntar não é autorizado.

## Pasta privada — contas e credenciais (nunca versionada)

Fica fora de `~/.verbo-ade`, na pasta de dados do app (`app.getPath('userData')/private`: `~/.config/Verbo ADE/private` no Linux). Quem lê e escreve nela é o servidor (veja [servidor.md](servidor.md)), que calcula o mesmo caminho sem o Electron (ou usa `VERBO_PRIVATE_DIR`).

```
private/
  connections.yaml                 as contas: id, provedor, rótulo, modo de login
  bindings.yaml                    agente → conta, nesta máquina
  chats.yaml                       chat → conta, nesta máquina
  projects.yaml                    os projetos abertos nesta máquina (os caminhos das raízes)
  sandboxes.yaml                   os sandboxes desta máquina: a pasta, a branch e as portas reservadas de cada um
  machine.yaml                     os limites desta máquina, somando os projetos: testes, sandboxes no ar, comandos da fila e comandos em background
  dictation.yaml                   os ajustes do ditado nesta máquina: o tamanho do pedaço, as threads do modelo de fala e a supressão de ruído
  triggers.json                    os gatilhos nesta máquina: o último horário tratado e as últimas execuções de cada um
  transcription.yaml               o modelo de fala escolhido para o ditado (sem ele, o Parakeet); os modelos baixados ficam em models/<modelo>/
  connections/<id>/home/           a pasta isolada da conta (CLAUDE_CONFIG_DIR ou CODEX_HOME)
  connections/<id>/workspace/      onde a conta trabalha nos testes (até as sandboxes)
  github.yaml                      as contas do GitHub: id e login
  github/<id>/                     a pasta isolada da conta do GitHub (o GH_CONFIG_DIR do gh, com o token dela)
  secrets/<nome>.sec               os segredos (API keys, segredos dos MCPs), selados com AES-256-GCM
  vault.key                        a chave do cofre (0600): o servidor sobe no boot, antes de qualquer login
  server.json                      quem é o servidor (id, nome)
  server.sock                      o socket local, onde a interface desta máquina conecta (0600)
```

Ao lado da `private/`, a pasta `sandboxes/<id>/` guarda a cópia (a worktree do git) de cada sandbox; veja [sandboxes.md](sandboxes.md).

### Isolamento entre contas

Cada conta roda o CLI do provedor com um ambiente próprio:

- **Claude Code:** `CLAUDE_CONFIG_DIR=connections/<id>/home`; com API key, `ANTHROPIC_API_KEY`.
- **Codex:** `CODEX_HOME=connections/<id>/home`; com API key, `CODEX_API_KEY` (pelo SDK).
- Do ambiente do app, nenhuma variável `ANTHROPIC_*`/`CLAUDE_*` (resp. `OPENAI_*`/`CODEX_*`) passa para a conta: nada vaza do app para a conta, nem de uma conta para a outra.
- O login por assinatura roda o próprio CLI (`claude auth login`, `codex login`; no servidor sem interface, `codex login --device-auth`) dentro da pasta da conta; o login, o histórico e as sessões ficam lá.
- **GitHub:** `GH_CONFIG_DIR=github/<id>`, e nenhuma variável `GH_*`/`GITHUB_*` do app (um `GH_TOKEN`, por exemplo) passa para o `gh` da conta. O login é o fluxo de dispositivo (`gh auth login --web`, com os escopos de sempre mais `workflow`): sem terminal, o `gh` mostra um código e a página `github.com/login/device`; a janela "Conectar ao GitHub", nas Contas, mostra o código e o link, e a conta fica registrada com o login do GitHub (`gh api user`) quando a pessoa termina. Remover a conta apaga a pasta dela; o token continua valendo no GitHub até a pessoa revogá-lo lá. Precisa do GitHub CLI (`gh`) instalado na máquina do servidor.

Com uma conta do GitHub conectada, todo chat num projeto (o da pessoa e o de cada agente, na cópia de trabalho da tarefa, se ela tem uma) recebe as ferramentas do GitHub, que usam essa conta (a primeira conectada):

- `push_branch`: manda os commits da branch em que o chat trabalha para o repositório do `origin` da pasta, pelo HTTPS do GitHub, com o `gh` da conta como credencial do git (`credential.helper=!gh auth git-credential`, com o `GH_CONFIG_DIR` dela). Um `origin` por SSH também serve: o push vai para o HTTPS do mesmo repositório. Nada é forçado, e a base da tarefa, `main` e `master` não recebem push direto (nem um HEAD solto).
- `open_pull_request {title, body, draft?}`: recusa com mudanças sem commit; senão manda a branch e abre o pull request dela para a base da tarefa (sem tarefa, a branch padrão do repositório). Se a branch já tem um, devolve o que existe. O merge fica com a pessoa.
- `wait_pull_request_checks {timeoutMinutes?}`: olha os checks do pull request da branch em 30 s, 1, 2 e 4 min e depois a cada 5 min enquanto nada muda (quando um check termina, volta aos 30 s), por até 30 min (ou o tempo dado), e devolve cada um; as esperas da mesma branch e conta dividem a leitura; sem cota no GitHub, responde na hora com os últimos checks e a hora em que a cota volta; dos que falharam, traz o log dos passos que falharam (`gh run view --log-failed`), para o agente corrigir, commitar e mandar de novo.
- `github {args}`: roda os comandos do `gh` que só leem, no repositório da pasta: `pr` (view, list, diff, checks, status), `issue` (view, list, status), `run` e `workflow` (view, list), `release` (view, list), `repo view`, `search` e `api` só no GET.

Os CLIs são os que vêm com os SDKs oficiais (`@anthropic-ai/claude-agent-sdk` e `@openai/codex-sdk`), na mesma versão para todo mundo. As futuras sandboxes entram pelo `cwd` de cada execução.

Os modelos que a interface oferece são os que o próprio CLI lista, pela primeira conta conectada do harness que responde: o Claude Code numa sessão que não manda nada (`supportedModels`, cada linha pelo modelo a que leva), o Codex pelo app-server (`model/list`, sem os escondidos). A lista vale uma hora; quando muda, o servidor avisa (`connections:harnesses`) e a interface relê os harnesses. Antes da primeira resposta (ou sem conta), valem os modelos que o adapter já conhece. Um modelo novo do provedor aparece sozinho quando o CLI da versão do app já o lista; um que só uma versão mais nova do CLI conhece pede subir a versão do SDK.

## Validação

`settings:validate` (pela ponte, `window.verbo.settings.validate({})`) confere as duas pastas e a ligação entre elas: `config/appearance.yaml`, o que não pertence a `~/.verbo-ade`, cada agente, `connections.yaml`, `bindings.yaml`, e cada ligação (agente e conta existem, mesmo provedor).

## Testar pela ponte (DevTools do app)

```js
await window.verbo.connections.add({
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
});
await window.verbo.connections.login({ id: 'claude-code-pessoal' }); // abre o navegador
await window.verbo.connections.status({ id: 'claude-code-pessoal' });
await window.verbo.connections.test({ id: 'claude-code-pessoal' }); // "ok"
await window.verbo.connections.add({
  provider: 'codex',
  label: 'Trabalho',
  auth: 'api-key',
  apiKey: '…',
});
await window.verbo.settings.validate({});
```
