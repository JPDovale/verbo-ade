# Pastas do usuário

O Imago guarda tudo em arquivos (YAML, JSON e Markdown), nunca num banco: o usuário pode ler, editar e versionar o que é dele, e não depende de infraestrutura nenhuma. São duas pastas, separadas de propósito.

## `~/.imago/` — configuração (pode ser versionada)

Só o que pode ir para um repositório git (o `git init` fica a cargo do usuário). Nenhuma credencial mora aqui: os schemas são estritos e recusam qualquer chave que não conhecem.

```
~/.imago/
  config/              as preferências, um arquivo por área
    appearance.yaml    tema, fonte e idioma (version: 1); opcional
  agents/<slug>/       uma pasta por agente (o slug é o codinome)
    agent.md           a configuração e o prompt de sistema
    memories/          as memórias do agente (por enquanto, só a pasta)
  rooms/<slug>/        uma pasta por sala (o slug vem do nome)
    room.md            os agentes, o líder, o fluxo entre eles e a missão
  .git/ .gitignore     permitidos, para quem versionar a pasta
```

Sem `config/appearance.yaml`, vale a aparência padrão: tema Imago Dark, fonte Inter (embutida no app) e interface em inglês. Cada troca feita em Configurações → Aparência grava o arquivo inteiro:

```yaml
version: 1
theme: imago-dark # o id de um dos temas do app (imago-dark, imago-light, tomorrow-night…)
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

## Pasta privada — contas e credenciais (nunca versionada)

Fica fora de `~/.imago`, na pasta de dados do app (`app.getPath('userData')/private`: `~/.config/Imago/private` no Linux).

```
private/
  connections.yaml                 as contas: id, provedor, rótulo, modo de login
  bindings.yaml                    agente → conta, nesta máquina
  connections/<id>/home/           a pasta isolada da conta (CLAUDE_CONFIG_DIR ou CODEX_HOME)
  connections/<id>/workspace/      onde a conta trabalha nos testes (até as sandboxes)
  secrets/<id>.bin                 a API key, criptografada pelo chaveiro do sistema (safeStorage)
```

### Isolamento entre contas

Cada conta roda o CLI do provedor com um ambiente próprio:

- **Claude Code:** `CLAUDE_CONFIG_DIR=connections/<id>/home`; com API key, `ANTHROPIC_API_KEY`.
- **Codex:** `CODEX_HOME=connections/<id>/home`; com API key, `CODEX_API_KEY` (pelo SDK).
- Do ambiente do app, nenhuma variável `ANTHROPIC_*`/`CLAUDE_*` (resp. `OPENAI_*`/`CODEX_*`) passa para a conta: nada vaza do app para a conta, nem de uma conta para a outra.
- O login por assinatura roda o próprio CLI (`claude auth login`, `codex login`) dentro da pasta da conta; o login, o histórico e as sessões ficam lá.
- No Linux sem chaveiro, o Electron só ofuscaria a chave: nesse caso ela não é salva (a conta por assinatura continua funcionando).

Os CLIs são os que vêm com os SDKs oficiais (`@anthropic-ai/claude-agent-sdk` e `@openai/codex-sdk`), na mesma versão para todo mundo. As futuras sandboxes entram pelo `cwd` de cada execução.

## Validação

`settings:validate` (pela ponte, `window.imago.settings.validate({})`) confere as duas pastas e a ligação entre elas: `config/appearance.yaml`, o que não pertence a `~/.imago`, cada agente, `connections.yaml`, `bindings.yaml`, e cada ligação (agente e conta existem, mesmo provedor).

## Testar pela ponte (DevTools do app)

```js
await window.imago.connections.add({
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
});
await window.imago.connections.login({ id: 'claude-code-pessoal' }); // abre o navegador
await window.imago.connections.status({ id: 'claude-code-pessoal' });
await window.imago.connections.test({ id: 'claude-code-pessoal' }); // "ok"
await window.imago.connections.add({
  provider: 'codex',
  label: 'Trabalho',
  auth: 'api-key',
  apiKey: '…',
});
await window.imago.settings.validate({});
```
