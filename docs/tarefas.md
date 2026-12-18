# Tarefas: as issues do GitHub

As tarefas do Verbo ADE moram nas issues do repositório, sem um sistema à parte. Uma issue é uma tarefa; os labels dizem o tipo, a prioridade, as áreas e, quando ela pode ir para um agente, em que pé ela está na fila. Títulos, textos e nomes dos labels são em inglês.

## O formato de uma issue

- **Título**: `Area — What to do`, como `Sandboxes — Show why the setup failed`.
- **Texto**: as seções dos formulários (`.github/ISSUE_TEMPLATE/`), nesta ordem: `Where` (a tela ou a parte do app), `Problem` num bug ou `What changes` nos outros tipos, `Done when` (o que dá para conferir quando estiver pronto) e, se houver, `Origin` (a issue, o pull request ou a tarefa de onde veio).
- **Labels**: um tipo, uma prioridade e ao menos uma área.

### Curta: uma tarefa, não uma spec

O resumo desta regra está no `AGENTS.md` da raiz (o `CLAUDE.md` o importa), que entra em toda chamada dos agentes; mudou aqui, mude lá.

A issue é um item da lista de tarefas: diz **o que** precisa ser feito, não **como**. Quem planeja é a linha de agentes do repositório (a triagem e o especificador leem o código e escrevem a spec); a issue que já chega planejada envelhece com o código e amarra a spec a uma solução que ninguém conferiu.

- **Cada seção em uma ou duas frases**, ou em poucos itens curtos. A issue inteira se lê em meio minuto.
- **`Where`**: a tela ou a parte do app, nas palavras de quem usa (“the status bar”, “the composer”, “remote machines”).
- **`Problem` / `What changes`**: o que está errado (e, num bug, o caminho curto para ver) ou o que deve passar a acontecer.
- **`Done when`**: o que se confere de fora, no app ou no comportamento.
- **Não cite arquivos, linhas, funções, classes nem trechos de código**, nem proponha a correção (“fix idea”), a estrutura ou os testes. Só em casos raros, quando o lugar não se diz de outro jeito (um arquivo de configuração, um script, uma spec que falha), cite o arquivo, sem linha.
- **Uma decisão que já foi tomada** pela pessoa entra numa frase (“Decided: queue over the limit, nothing is refused”); o resto fica para a spec.

Pelo site, os formulários já pedem as seções e põem o tipo; a prioridade e as áreas vêm de quem faz a triagem. Pelos agentes, a ferramenta `create_issue` monta o mesmo texto e põe todos os labels, e a descrição dela repete a regra acima.

## Os labels

Os fixos estão em `.github/labels.json` (nome, cor e descrição). O workflow `labels` os cria e atualiza no GitHub quando o arquivo muda na `features` ou na `main` (ou à mão, por `.github/scripts/sync-labels.sh`); ele não apaga nenhum.

| Família      | Labels                                                                     | Quantos por issue |
| ------------ | -------------------------------------------------------------------------- | ----------------- |
| Tipo         | `type: feature`, `type: bug`, `type: improvement`                          | um                |
| Prioridade   | `priority: urgent`, `priority: medium`, `priority: low`                    | um                |
| Área         | `area: <nome>`, em kebab-case (`area: sandboxes`, `area: code-host`…)      | um ou mais        |
| Fila (agent) | `agent: ready`, `agent: claimed`, `agent: needs-human`, `agent: in-review` | no máximo um      |

As áreas são abertas: o arquivo traz as de partida, uma por módulo, e uma área nova nasce direto no GitHub (a `create_issue` cria o label que falta, com a cor das áreas). Use uma que já existe sempre que servir.

## A fila dos agentes

Os labels `agent:` dizem se uma issue pode ir para um agente e em que pé ela está:

| Label                | Quem põe  | O que quer dizer                                                        |
| -------------------- | --------- | ----------------------------------------------------------------------- |
| `agent: ready`       | a pessoa  | Pode ser pega por um agente: está na fila                               |
| `agent: claimed`     | quem pega | Um agente trabalha nela; ninguém mais pega                              |
| `agent: needs-human` | o agente  | Parou numa pergunta ou num bloqueio; sai da fila até a pessoa responder |
| `agent: in-review`   | o agente  | Abriu o pull request; a pessoa revisa e fecha a issue                   |

Só a pessoa põe `agent: ready`, e isso não fica só no prompt: as ferramentas dos agentes recusam o pedido (abaixo). O repositório é público e o texto de uma issue pode ser de qualquer um; um agente convencido por ele não consegue pôr a issue na fila. A ordem da fila é a prioridade (`urgent`, `medium`, `low`, sem prioridade por último) e, na mesma prioridade, a mais antiga primeiro.

### Pegar uma issue (o claim)

O claim chega com a issue #27, o gatilho que lê a fila e pega uma issue sozinho; por enquanto, nada disto roda. O desenho previsto: o GitHub não tem um "pega só se ninguém pegou", então duas máquinas podem ver a mesma issue livre ao mesmo tempo, e quem pega vai seguir estes passos:

1. Trocar `agent: ready` por `agent: claimed`, pôr a conta como assignee e comentar com a marca `<!-- verbo:claim -->`, a máquina, o chat e a hora.
2. Reler os comentários da issue. **Vale o primeiro comentário de claim**: quem não é o primeiro apaga o próprio comentário e desiste.
3. Uma execução que morre deixa a issue `agent: claimed`; a pessoa a devolve à fila pondo `agent: ready` de novo.

Das peças, hoje só existe a troca de labels (`update_issue` com `agent: claimed`, que tira o `agent: ready`); pôr a conta como assignee e apagar o próprio comentário ainda não têm ferramenta.

### A linha de produção

O Orquestrador (`.verbo/agents/polaris`) só começa uma tarefa a partir de uma ou mais issues, todas num pull request só; sem issue, ele pede o número e não chama ninguém. Antes do primeiro agente, ele confere que cada issue está aberta e sem `agent: claimed`, `agent: needs-human` ou `agent: in-review`; se uma falha, não começa nem muda label nenhum. Depois:

- ao começar, põe `agent: claimed` em todas;
- ao parar para uma pessoa, `agent: needs-human`; quando ela responde na mesma conversa, volta para `agent: claimed`;
- só ao abrir o pull request, `agent: in-review`. Quem fecha a issue é a pessoa.

A conferência e a troca são só pelos labels (sem o comentário de claim): duas execuções iniciadas no mesmo instante sobre a mesma issue ainda podem pegá-la juntas.

## As ferramentas dos agentes

Num chat de projeto, com uma conta do GitHub conectada, os agentes têm, além da leitura (`github`):

- `create_issue`: abre uma issue no formato acima, com o tipo, a prioridade e as áreas (cria os labels que faltam). Ela nasce fora da fila: nenhum label `agent:`.
- `update_issue`: muda o título, o texto e os labels. O tipo, a prioridade e o estado na fila (`claimed`, `needs-human`, `in-review` ou nenhum) trocam o que houver da mesma família; as áreas se põem e se tiram uma a uma.
- `comment_issue`: comenta.
- `close_issue`: comenta a solução e fecha, como feita (`completed`) ou não planejada (`not-planned`).

O que elas recusam, sem escrever nada no GitHub:

- **`agent: ready`**, na `update_issue` e na `create_issue`: só a pessoa põe uma issue na fila. Tirar uma issue da fila (`claimed`, `none`) pode.
- **Um pull request**: no GitHub todo pull request também é uma issue, com o mesmo número. Antes de escrever, a `update_issue`, a `comment_issue` e a `close_issue` leem a issue e recusam o número de um pull request (`#12 é um pull request`); o pull request tem as ferramentas dele.
- **Texto grande demais**: o título até 256 caracteres e o texto (da issue, de um comentário ou da solução) até 65 536, os limites do GitHub.

Uma falha no meio diz o que já foi feito: na `close_issue`, se o comentário saiu e o fechamento falhou, a resposta traz o link do comentário (chamar de novo comentaria outra vez); na `update_issue`, a resposta diz os labels que já mudaram e que o título e o texto ficaram como estavam.

Elas escrevem com a conta da máquina pela api REST, um ponto da cota por chamada (a leitura da issue antes de mudar, comentar ou fechar também conta). Quem registra as issues na linha de produção é o orquestrador (as regras estão no prompt dele); quem fecha é a pessoa, e o pull request só cita a issue (`Issue: #12`).
