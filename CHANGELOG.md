# Novidades

O que mudou em cada versão do Verbo ADE, da mais nova para a mais antiga. É o mesmo texto da página **Novidades**, nas Configurações do app, e das notas de cada release no GitHub.

## 0.0.3 — 2026-12-09

### Novo

- Página **Novidades** nas Configurações: o que mudou em cada versão, com a instalada marcada.

### Correções

- Uma atualização que muda o serviço do sistema chega sozinha: ao subir, o servidor regrava o serviço com a definição da versão nova, sem reinstalar nada.
- Parar o servidor não o derruba mais no meio do encerramento: o sistema espera ele sair antes de desmontar o AppImage.
- Ao subir, o servidor desmonta as montagens do AppImage que reinícios anteriores deixaram mortas em `/tmp`.

## 0.0.2 — 2026-12-09

### Correções

- Os agentes rodam no app instalado: o Claude Code e o Codex eram chamados de dentro do pacote e não subiam.
- Abrir o app não reinicia mais o servidor à toa: a versão do servidor é comparada pelo conteúdo do código.
- Depois de uma atualização, o servidor volta pelo serviço do sistema, sem um segundo servidor solto disputando com ele.
- Integrado pelo Gear Lever, o app aparece uma vez só no menu.

## 0.0.1 — 2026-12-09

Primeira versão alfa.

### Novo

- Fluxos de agentes versionados no projeto (`.verbo`) e compartilhados com o time.
- Execução isolada: cada tarefa na sua worktree, com sandboxes que não se misturam na mesma máquina.
- Evals determinísticos que o agente não pula.
- Automações com gatilhos agendados.
- AppImage para Linux que se atualiza sozinho, com o servidor junto.
