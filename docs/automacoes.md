# Automações: gatilhos de agentes

Um **gatilho** liga um agente do projeto a um momento: um horário do cron, ou a vez de um pull request aberto no repositório (veja [A fila dos pull requests](#a-fila-dos-pull-requests)). O gatilho só diz quando. Quem faz o trabalho é o agente, com as instruções dele: o gatilho não tem tarefa própria. A cada horário, o agente ganha um chat novo no projeto, com o contexto limpo, numa cópia de trabalho só daquela execução.

## O arquivo: `.verbo/triggers/<slug>.yaml`

Os gatilhos são do projeto e vão para o git com ele, um arquivo por gatilho:

```yaml
name: Revisão diária
agent: vega # o slug de um agente do projeto (.verbo/agents/vega)
cron: 0 9 * * 1-5 # minuto, hora, dia do mês, mês, dia da semana
timezone: America/Sao_Paulo # um fuso IANA
```

Um gatilho da fila dos pull requests não tem cron nem fuso; no lugar, diz as contas da hospedagem que revisam, aprovam e fazem o merge (ao menos uma):

```yaml
name: Revisão de pull requests
agent: revisor
on: pull-requests
reviewers:
  - ana
  - verbo-bot
bases:
  - features
```

`bases` é opcional: as branches de destino que o agente revisa, pelo nome exato. Um pull request para outra branch (`dev`, por exemplo) nem entra na fila, nem à mão: fica para uma pessoa revisar. Sem o campo, entram todos.

O cron tem os 5 campos de sempre: `*`, listas (`1,15`), faixas (`1-5`), passos (`*/15`, `10-50/10`), os nomes dos meses e dos dias em inglês (`jan`, `mon`) e o 7 como domingo. Valem também `@hourly`, `@daily` (`@midnight`), `@weekly`, `@monthly` e `@yearly` (`@annually`). Com o dia do mês e o dia da semana restritos, basta um dos dois bater, como no cron do Unix. Os horários são os do fuso do arquivo: um horário que a mudança de horário de verão pula roda logo depois do salto, e um que se repete roda na primeira vez.

O slug vem do nome quando o gatilho é criado (`revisao-diaria`, `revisao-diaria-2` se já existe). Um arquivo que não se lê aparece na página das automações com o erro, e editá-lo pelo app grava por cima.

## Ligado por pessoa e por máquina

Um gatilho versionado não dispara na máquina de todo mundo que clona o repositório, nem em toda máquina da mesma pessoa. Ele dispara numa máquina só com **duas portas ligadas**:

- **A da pessoa**, no arquivo dela em `.verbo/people/<pessoa>.yaml`, versionado com o projeto (vale em todas as máquinas dela):

  ```yaml
  version: 1
  triggers: [revisao-diaria]
  ```

- **A da máquina**, um flag no estado da máquina (`triggers.json` da pasta privada, fora do git). Uma máquina que nunca decidiu nada sobre o gatilho fica desligada: ele não dispara nela, e nunca dispara atrasado um horário que passou antes de ela ser ligada.

O que se faz pela interface (ou por `triggers:arm`) tem três caminhos:

- **Ligar nesta máquina** liga o flag dela e, se faltar, a pessoa. Se o gatilho não disparava aqui (a pessoa ou a máquina desligada), a contagem recomeça: os horários de antes não disparam.
- **Desligar nesta máquina** mexe só no flag dela: as outras máquinas em que ele está ligado continuam disparando. Não precisa da pessoa.
- **Desligar para você** tira o gatilho do arquivo da pessoa: ele para em todas as máquinas, e os flags de cada uma ficam. Religar a pessoa traz de volta as mesmas máquinas em que ele estava ligado (uma que manteve o flag volta com a contagem antiga e pode disparar uma vez, atrasado, o último horário perdido).

Quem cria um gatilho já sai com ele ligado para si e na máquina em que criou. Os outros veem o gatilho desligado até ligarem. Sem `user.name` no git não há pessoa: o gatilho é gravado, mas não liga para ninguém. Editar um gatilho mantém as duas portas como estavam; apagá-lo tira a pessoa e esquece o estado (o flag junto) nesta máquina.

O ponto que junta as duas portas é um só: a leitura dos gatilhos (`ScanService`) diz, de cada um, `armed` (dispara nesta máquina: ligado para a pessoa e nesta máquina) e `person` (ligado para a pessoa). O agendador e a fila dos pull requests leem só `armed`.

## O estado da máquina (fora do git)

Na pasta privada, `triggers.json` (versão 2) guarda, de cada gatilho (pelo slug e pela pasta do projeto, `<slug>@<pasta>`), se ele está ligado nesta máquina (`armed`), o último horário do cron já tratado e as últimas 20 execuções: quando, se saiu atrasada ou foi à mão, o chat e o erro, se houve. Um gatilho sem entrada está desligado nesta máquina. Ligar um gatilho que não disparava aqui, ou editá-lo, recomeça a contagem: os horários que passaram antes não disparam. Marcar um horário, guardar uma execução ou anotar um erro mantêm o flag; uma entrada que nasce assim (como a de um "Disparar agora" num gatilho desligado aqui) nasce desligada.

A atualização da versão 1 para a 2 liga o flag em toda entrada que já existia: a máquina fica ligada exatamente onde o gatilho já tinha estado, e desligada nas outras. Uma entrada que existia sem a pessoa ligada continua sem disparar (falta a porta da pessoa); logo depois da atualização, o que dispara é o que já disparava antes ou menos.

Fazer de uma pasta o repositório principal (`projects:promote`) desliga os gatilhos de todas as pessoas no arquivo delas; depois, a interface chama `triggers:forget` com a pasta antiga e com a nova raiz, e o estado desta máquina das duas sai: os gatilhos que saíram de lá não deixam flag órfão, e um flag de uma vida anterior da nova raiz não religa os que chegaram. Se esse esquecimento falha, a troca vale assim mesmo: as entradas que sobram não disparam, porque o arquivo da pessoa perdeu os gatilhos.

## Quando dispara

O agendador é uma rotina do servidor (veja [servidor.md](servidor.md#rotinas)): ele confere os gatilhos ligados para a pessoa e nesta máquina nos projetos abertos nela, ao subir e a cada horário (no máximo a cada minuto).

- **Recuperação**: um horário que passou com a máquina desligada dispara quando o servidor volta. Vários horários perdidos viram um disparo só, o do último. A execução vem marcada como atrasada, e a mensagem diz ao agente que ela começou depois do horário.
- **Uma vez só**: o horário é marcado como tratado antes do disparo. Se o servidor cai no meio, ele não dispara de novo.
- **Sem sobreposição**: se a execução anterior do gatilho ainda roda, o horário é pulado e fica nas execuções com o motivo.
- **À mão**: "Disparar agora" roda o gatilho na hora, sem mexer na contagem dos horários.

Cada execução cria uma worktree nova a partir da branch base do projeto (veja [sandboxes.md](sandboxes.md#a-cópia-de-trabalho-de-uma-tarefa)), abre um chat do agente nela e manda a mensagem do disparo: de onde veio a chamada e que ninguém acompanha. Os evals do agente rodam no fim, como numa delegação. O chat aparece na barra, no projeto, como os outros.

## A fila dos pull requests

Um gatilho com `on: pull-requests` chama o agente para revisar os pull requests abertos no repositório do `origin` do projeto, **um de cada vez, do mais antigo para o mais novo**:

- **O da vez** é o pull request aberto mais antigo (pela data em que foi aberto), rascunho ou não, para uma das `bases` (se o gatilho as diz), cujo commit da ponta ainda não foi revisado.
- **Quem espera uma pessoa não segura a fila**: um pull request que o agente revisou e deixou sem merge (pedindo uma pessoa) sai da vez, e o seguinte entra. A conversa daquela revisão fica na barra lateral do projeto: a pessoa responde nela, e o agente segue dali (muda o código, manda para a branch, faz o merge).
- **Commit novo, revisão nova**: cada execução guarda o número e o commit revisado. O mesmo commit não chama o agente de novo; um commit novo de outra pessoa, sim, antes dos mais novos. O commit que o próprio agente manda (`push_pull_request_branch`) passa a ser o revisado da conversa e não chama outra revisão. Uma execução que não começou (a cópia ou o chat falharam) também conta, mas só até outra execução do gatilho começar depois dela: enquanto o problema dura, ela não se repete a cada olhada; resolvido, o pull request volta à fila na vez dele (o mais antigo primeiro).
- **Sem sobreposição**: enquanto alguma conversa do gatilho roda (a revisão nova, ou uma antiga em que a pessoa escreveu), nada sai.
- **À mão**: "Disparar agora" revisa o da vez; sem nenhum pendente, o mais antigo aberto, de novo.

A rotina olha a fila a cada cinco minutos, nos projetos abertos em que o gatilho está ligado para a pessoa e nesta máquina, a mesma regra das duas portas dos horários (sem nenhum gatilho de pull requests ligado assim, ela não chama a hospedagem), pela conta da hospedagem desta máquina que está em `reviewers` (o login, sem diferença de maiúsculas; a primeira conectada que bate). Sem nenhuma delas conectada, a fila não anda nesta máquina e o problema fica no log do servidor; ligado em várias máquinas, só anda onde uma dessas contas está. Cada olhada lê os pull requests abertos pela api REST, condicional (`ETag`): sem mudança desde a anterior, o GitHub responde 304 e a olhada não gasta a cota; um pull request novo aparece na fila em até 5 minutos. A leitura passa pelo orçamento da cota da conta (veja [servidor.md](servidor.md)): sem saldo, a olhada é pulada, o log do servidor diz o recurso e a hora em que a cota volta, e a fila anda na primeira olhada depois disso. A cópia de trabalho da execução sai do commit do pull request (buscado do `origin` pela referência que a hospedagem dá, como `refs/pull/12/head` no GitHub, guardada em `refs/verbo/remote/…`), numa branch nova; a base dela segue a do projeto. A mensagem diz ao agente o número, o título, o link, as branches, o commit e a conta. O que fazer com a revisão está nas instruções do agente.

O chat da execução ganha, além das leituras de sempre da hospedagem, três ferramentas presas àquele pull request e àquela conta:

- `review_pull_request`: publica a revisão com o veredito (`event`: `approve`, `request-changes` ou `comment`), o texto (`body`) e, se quiser, comentários em linhas (`comments`: `path`, `line`, `body`). A revisão fica no commit revisado.
- `merge_pull_request`: faz o merge (`method`: `merge`, `squash` ou `rebase`), só se a ponta do pull request ainda for o commit revisado (`--match-head-commit` no GitHub): um push de outra pessoa depois da revisão barra o merge. Um rascunho sai do rascunho antes (`gh pr ready`), com a mesma conta.

- `push_pull_request_branch`: manda os commits da cópia (o `HEAD`) para a branch do pull request, sem forçar, como depois de trazer a base com merge e resolver um conflito, ou de corrigir um check. Só vale com a branch no mesmo repositório (de um fork, não aparece). O commit mandado passa a ser o revisado (gravado no chat): o merge vale para ele, na mesma conversa.

Um chat sem revisão (ou numa máquina sem a conta) não tem essas ferramentas.

## Onde fica na interface

- **Janela do agente** (pela galeria do projeto): a seção **Gatilhos** lista os que chamam o agente e cria um novo para ele.
- **Configurações do projeto**: a seção **Revisão de pull requests** lista os gatilhos da fila e cria um novo, já nela.
- **Automações** (o ícone de calendário na barra de atividades): os gatilhos do projeto do contexto atual (a aba escolhida na faixa de contextos da barra de título) e os de cada pasta dele aberta nesta máquina como projeto, um grupo por projeto (o principal primeiro), cada um com o liga/desliga desta máquina (a máquina em foco: a local ou a remota), o horário por extenso, o próximo horário, a última execução (com o atalho para o chat dela), disparar agora, editar e apagar. O interruptor ligado é o "dispara nesta máquina"; desligá-lo desliga só nela. Ligado para a pessoa mas desligado nesta máquina, o pé diz "Ligado para você; desligado nesta máquina". Ligado para a pessoa, a linha tem também "Desligar para você em todas as máquinas". Na Pessoal, que não tem gatilhos, a página convida a abrir um projeto; os gatilhos de outro projeto aparecem só na aba do contexto dele.

O formulário fica no lugar da linha, sem modal: o nome, o agente, o horário (de hora em hora, todo dia, dias úteis, toda semana, a expressão do cron ou os pull requests), o fuso e os próximos 5 horários (a fila dos pull requests não tem nenhum dos dois: pede as contas que revisam).

## Pela ponte

`triggers:list` (`project?`), `triggers:save` (sem `slug`, cria; com `cron` e `timezone`, ou com `on: pull-requests`, `reviewers` e, se quiser, `bases`), `triggers:remove`, `triggers:arm` (`on` e, se quiser, `scope`: `machine` ou `person`), `triggers:forget` (`project`: esquece o estado desta máquina dos gatilhos daquela pasta exata e devolve quantos, em `forgotten`), `triggers:fire` e `triggers:preview` (`cron`, `timezone`: os próximos 5 horários). Apagar um gatilho tira o arquivo, desliga para a pessoa e esquece o estado dele nesta máquina.

No `triggers:arm`, `on: true` liga as duas portas, com ou sem `scope`; `on: false` com `scope: 'machine'` desliga só nesta máquina, e com `scope: 'person'` (ou sem `scope`, como no app de antes) desliga para a pessoa. Um `scope` fora desses é `invalid-input`. Contra um servidor que manda `person`, o interruptor manda `scope: 'machine'` (ao ligar e ao desligar) e "Desligar para você" manda `scope: 'person'`. Contra um servidor de versão anterior (gatilhos sem `person`), que não conhece o `scope`, a interface manda `triggers:arm` sem ele: ligar liga, e o interruptor e "Desligar para você" desligam para a pessoa. Cada gatilho devolvido traz `armed` (dispara nesta máquina) e `person` (ligado para a pessoa); um servidor de versão anterior não manda `person`, e a interface o lê como o `armed`.
