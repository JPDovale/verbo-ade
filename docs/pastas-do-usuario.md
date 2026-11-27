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
  rooms/<slug>/        uma pasta por sala (o slug vem do nome)
    room.md            os agentes, o líder, o fluxo entre eles e a missão
  chats/<id>/          uma pasta por chat independente (o id é a data e um sufixo)
    chat.md            o título, o runtime (provedor, modelo, esforço, permissões) e a sessão
    messages.jsonl     o histórico: um evento por linha, só de acréscimo
    attachments/       as imagens (as enviadas e as que o assistente trouxe)
    outputs/           a saída inteira de cada comando (só nesta máquina, ignorada pelo git)
  .git/ .gitignore     permitidos, para quem versionar a pasta
```

Sem `config/appearance.yaml`, vale a aparência padrão: tema Verbo Dark, fonte Inter (embutida no app) e interface em inglês. Cada troca feita em Configurações → Aparência grava o arquivo inteiro:

```yaml
version: 1
theme: verbo-dark # o id de um dos temas do app (verbo-dark, verbo-light, tomorrow-night…)
font: Fira Sans # uma família instalada no sistema; sem ela, a Inter
language: pt # en | pt
```

Um agente é uma pasta. O `agent.md` dela é um Markdown com frontmatter: o frontmatter diz quem ele é (o nome, o codinome, o mascote) e como ele roda, o corpo é o prompt de sistema. A pasta `memories/` nasce junto com o agente, vazia, e apagar o agente apaga a pasta inteira.

O codinome é um nome de estrela do catálogo da IAU (`src/shared/schemas/star.schema.ts`), sorteado entre os que nenhum agente usa; sem nome, o agente usa o codinome. O mascote é o corpo da estrela e a cor.

```markdown
---
name: Revisor
description: Revisa pull requests
codename: Vega
avatar:
  shape: hexa # classic | chubby | pointy | sparkle | twinkle | hexa | hepta | burst | sun | flower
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

Um repositório git com a pasta `.verbo` é um ambiente do Verbo ADE, como o `.vscode` é do VS Code: os agentes e as salas dele vão para o git junto com o código, e quem clonar o repositório trabalha com os mesmos. Os projetos se abrem pela barra lateral (Ambiente → “+”, com a pasta digitada ali mesmo); abrir uma pasta abre a raiz do repositório que a contém e, se a `.verbo` não existe, cria só o `verbo.yaml`. A lista dos abertos é desta máquina (`projects.yaml`, na pasta privada); fechar um projeto só o tira da lista.

```
<projeto>/.verbo/
  verbo.yaml                 version: 1 e o nome do ambiente
  agents/<slug>/agent.md     o mesmo formato de ~/.verbo-ade/agents (o runtime é o padrão do projeto)
  rooms/<slug>/room.md       o mesmo formato de ~/.verbo-ade/rooms, só com agentes do projeto
  people/<pessoa>.yaml       como cada agente roda para cada pessoa (um arquivo por pessoa)
```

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
```

Qual runtime vale num chat do projeto: o da pessoa em `people/`, senão o padrão do `agent.md`. A janela do agente mostra os dois (“Como você roda”), troca o da pessoa ou volta ao padrão, e avisa quando não há conta conectada do provedor com que o agente roda para ela. A conta continua sendo uma escolha da máquina (`bindings.yaml`).

Os chats de um projeto ficam em `~/.verbo-ade/chats`, como os outros (o histórico é de cada pessoa, não do repositório), com a raiz do projeto no `project` do `chat.md`. Eles trabalham na pasta do projeto (o `cwd` do turno), e os agentes e as salas que eles chamam ou a quem delegam são os da `.verbo`; uma tarefa delegada fica no mesmo projeto. A barra lateral mostra só os chats do ambiente escolhido.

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
```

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
  connections/<id>/home/           a pasta isolada da conta (CLAUDE_CONFIG_DIR ou CODEX_HOME)
  connections/<id>/workspace/      onde a conta trabalha nos testes (até as sandboxes)
  secrets/<nome>.sec               os segredos (API keys, segredos dos MCPs, tokens das máquinas pareadas), selados com AES-256-GCM
  vault.key                        a chave do cofre (0600): o servidor sobe no boot e roda em VMs sem chaveiro
  server.json                      quem é o servidor (id, nome), o acesso pela rede e o TLS dele
  devices.json                     as máquinas pareadas com este servidor (o token de cada uma fica no cofre)
  pairings.json                    os códigos de pareamento ainda não usados
  server.sock                      o socket local, onde a interface desta máquina conecta (0600)
```

A interface guarda, na pasta de dados do app (fora de `private/`), só o que é dela:

```
servers.json                       os servidores que ela conhece (o desta máquina e os remotos) e o ativo
tokens/server-<id>.bin             o token desta máquina em cada servidor remoto, no chaveiro do sistema (safeStorage)
```

### Isolamento entre contas

Cada conta roda o CLI do provedor com um ambiente próprio:

- **Claude Code:** `CLAUDE_CONFIG_DIR=connections/<id>/home`; com API key, `ANTHROPIC_API_KEY`.
- **Codex:** `CODEX_HOME=connections/<id>/home`; com API key, `CODEX_API_KEY` (pelo SDK).
- Do ambiente do app, nenhuma variável `ANTHROPIC_*`/`CLAUDE_*` (resp. `OPENAI_*`/`CODEX_*`) passa para a conta: nada vaza do app para a conta, nem de uma conta para a outra.
- O login por assinatura roda o próprio CLI (`claude auth login`, `codex login`) dentro da pasta da conta; o login, o histórico e as sessões ficam lá.

Os CLIs são os que vêm com os SDKs oficiais (`@anthropic-ai/claude-agent-sdk` e `@openai/codex-sdk`), na mesma versão para todo mundo. As futuras sandboxes entram pelo `cwd` de cada execução.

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
