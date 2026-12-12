# Tarefas: as issues do GitHub

As tarefas do Verbo ADE moram nas issues do repositório, sem um sistema à parte. Uma issue é uma tarefa; os labels dizem o tipo, a prioridade, as áreas e, quando ela pode ir para um agente, em que pé ela está na fila. Títulos, textos e nomes dos labels são em inglês.

## O formato de uma issue

- **Título**: `Area — What to do`, como `Sandboxes — Show why the setup failed`.
- **Texto**: as seções dos formulários (`.github/ISSUE_TEMPLATE/`), nesta ordem: `Where` (a tela, o módulo ou os arquivos), `Problem` num bug ou `What changes` nos outros tipos, `Done when` (o que dá para conferir quando estiver pronto) e, se houver, `Origin` (a issue, o pull request ou a tarefa de onde veio).
- **Labels**: um tipo, uma prioridade e ao menos uma área.

Pelo site, os formulários já pedem as seções e põem o tipo; a prioridade e as áreas vêm de quem faz a triagem. Pelos agentes, a ferramenta `create_issue` monta o mesmo texto e põe todos os labels.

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

Só a pessoa põe `agent: ready`. A ordem da fila é a prioridade (`urgent`, `medium`, `low`, sem prioridade por último) e, na mesma prioridade, a mais antiga primeiro.

### Pegar uma issue (o claim)

O GitHub não tem um "pega só se ninguém pegou", então duas máquinas podem ver a mesma issue livre ao mesmo tempo. Quem pega segue estes passos:

1. Troca `agent: ready` por `agent: claimed`, põe a conta como assignee e comenta com a marca `<!-- verbo:claim -->`, a máquina, o chat e a hora.
2. Relê os comentários da issue. **Vale o primeiro comentário de claim**: quem não é o primeiro apaga o próprio comentário e desiste.
3. Uma execução que morre deixa a issue `agent: claimed`; a pessoa a devolve à fila pondo `agent: ready` de novo.

O gatilho que lê a fila e faz o claim sozinho ainda não existe: é a issue #27.

## As ferramentas dos agentes

Num chat de projeto, com uma conta do GitHub conectada, os agentes têm, além da leitura (`github`):

- `create_issue`: abre uma issue no formato acima, com o tipo, a prioridade e as áreas (cria os labels que faltam).
- `update_issue`: muda o título, o texto e os labels. O tipo, a prioridade e o estado na fila trocam o que houver da mesma família; as áreas se põem e se tiram uma a uma.
- `comment_issue`: comenta.
- `close_issue`: comenta a solução e fecha, como feita (`completed`) ou não planejada (`not-planned`).

Elas escrevem com a conta da máquina pela api REST, um ponto da cota por chamada. Quem registra as issues na linha de produção é o orquestrador (as regras estão no prompt dele); quem fecha é a pessoa, e o pull request só cita a issue (`Issue: #12`).
