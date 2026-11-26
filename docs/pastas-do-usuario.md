# Pastas do usuário

O Imago guarda tudo em arquivos (YAML, JSON e Markdown), nunca num banco: o usuário pode ler, editar e versionar o que é dele, e não depende de infraestrutura nenhuma. São duas pastas, separadas de propósito.

## `~/.imago/` — configuração (pode ser versionada)

Só o que pode ir para um repositório git (o `git init` fica a cargo do usuário). Nenhuma credencial mora aqui: os schemas são estritos e recusam qualquer chave que não conhecem.

```
~/.imago/
  imago.yaml           preferências gerais (version: 1); opcional
  agents/<slug>.md     um agente por arquivo
  .git/ .gitignore     permitidos, para quem versionar a pasta
```

Um agente é um Markdown com frontmatter: o frontmatter diz como ele roda, o corpo é o prompt de sistema.

```markdown
---
name: Revisor
description: Revisa pull requests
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

`settings:validate` (pela ponte, `window.imago.settings.validate({})`) confere as duas pastas e a ligação entre elas: `imago.yaml`, o que não pertence a `~/.imago`, cada agente, `connections.yaml`, `bindings.yaml`, e cada ligação (agente e conta existem, mesmo provedor).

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
