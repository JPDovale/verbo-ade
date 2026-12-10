# Novidades

O que mudou em cada versão do Verbo ADE, da mais nova para a mais antiga. É o mesmo texto da página **Novidades**, nas Configurações do app, e das notas de cada release no GitHub.

## 0.0.4 — 2026-12-10

### Novo

- **Contextos em abas.** O seletor de contexto virou uma faixa de abas na barra de título: a **Pessoal** fica fixa e em primeiro lugar, e cada projeto aberto ganha a própria aba. O **+** no fim da faixa abre um contexto novo.
- **Uma mesa de janelas por contexto.** Cada contexto guarda as próprias janelas (chats, navegador, automações) e a disposição delas, que volta ao reabrir o app, mesmo se um projeto falhar por um momento ao ser lido. O texto e as imagens que ainda não foram enviados continuam lá quando você troca de aba.
- **Navegador e automações separados por contexto.** As abas do navegador embutido e a página de automações mostram só o que é do contexto atual, inclusive as pastas que fazem parte dele. As abas do navegador de um chat apagado vão para a **Pessoal**, onde dá para fechá-las.
- **Avisos sem interromper.** Quando um chat de outro contexto precisa de você, a aba desse contexto ganha um sinal, e nenhuma janela se abre sozinha.
- **Limites da máquina.** Em **Configurações → Máquina**, você define quantas execuções de testes, quantos sandboxes no ar e quantos comandos pesados podem rodar ao mesmo tempo, somando todos os projetos. Assim dois contextos abertos não disputam CPU e memória.
  - Cada trabalho roda quando cabe no limite do projeto e no da máquina. As vagas vão por ordem de chegada entre todos os projetos.
  - Quem está esperando mostra o motivo: a fila do projeto ou a da máquina.
  - Os limites ficam no `machine.yaml` da pasta privada, que não é versionado. Uma mudança feita à mão no arquivo vale já na próxima decisão das filas, sem reiniciar o servidor.
  - Sem nenhum limite definido, tudo funciona como antes.
- **Fluxo de agentes do próprio Verbo ADE.** O repositório agora tem a sua `.verbo`: uma sala que leva uma tarefa do pedido ao pull request, com Orquestrador, Triagem, Especificador, Implementador, Revisor e Revisor de design, mais os evals e as baterias de qualidade do projeto.

### Melhorias

- **Modo web da interface** (`pnpm dev:web`), para quem desenvolve o Verbo. A interface do app roda num navegador comum, ligada a um servidor isolado. É por ele que o Revisor de design confere as telas com o navegador do Verbo.
  - Só escuta em `127.0.0.1` e exige um token por execução, a origem e o host da própria página.
  - Não entra no app instalado.
- **App de desenvolvimento isolado num sandbox.** Com `VERBO_USER_DATA`, `VERBO_CONFIG_DIR` e `RENDERER_PORT`, o `pnpm dev` usa pastas, socket e porta próprios. Assim ele não fala com o Verbo instalado que roda os agentes.

### Correções

- Em desenvolvimento, um `APPIMAGE` herdado do terminal não sobe mais o servidor da versão instalada no lugar do servidor da cópia.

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
