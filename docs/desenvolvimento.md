# Desenvolvimento

Como o Verbo ADE é feito e como trabalhar no código dele.

## Stack

- [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/)
- React 19 + TypeScript
- pnpm

## Estrutura

```
src/
  shared/    código universal: kernel (Result, contratos, ponte), contratos do IPC, a ponte
  server/    o servidor (Node puro): agentes, salas, chats e contas; sobe no boot e segue sem a interface
  main/      processo principal: a janela, a lista de servidores e o repasse de tudo ao servidor
  preload/   a ponte segura: expõe window.verbo a partir dos contratos
  renderer/  UI em React: módulos com views, components e hooks
tools/quality/  os gates de qualidade (estrutura, testes, política de diff…)
site/           a página de apresentação do projeto: um HTML só, sem build
```

A arquitetura e as regras que a sustentam estão em [docs/qualidade.md](qualidade.md); as pastas do usuário (agentes, contas, isolamento), em [docs/pastas-do-usuario.md](pastas-do-usuario.md); o servidor (boot, o servidor sem interface, as máquinas remotas, segurança), em [docs/servidor.md](servidor.md); a branch base e os sandboxes dos projetos, em [docs/sandboxes.md](sandboxes.md); o navegador embutido (a janela dele e as ferramentas `browser_*` dos agentes), em [docs/navegador.md](navegador.md); o empacotamento e a atualização automática, em [docs/atualizacao.md](atualizacao.md); a medição de desempenho da interface (a carga, o build de produção, os cenários e o instrumento), em [docs/desempenho.md](desempenho.md); as tarefas, nas issues do GitHub (o formato, os labels e a fila dos agentes), em [docs/tarefas.md](tarefas.md).

## Comandos

O Node do projeto é o do `.node-version`: o CI usa exatamente ele, porque algumas specs conferem mensagens de erro do próprio Node. Ao trocar de Node, troque o arquivo junto.

As specs da categoria `browser` rodam num Chromium de verdade (o projeto `browser` do Vitest, pelo Playwright). Instale-o uma vez por máquina, depois do `pnpm install`, para o `pnpm check` e o `pnpm test` rodarem: `pnpm exec playwright install chromium` (num Linux sem as bibliotecas do navegador, com `--with-deps`). Sem ele, o gate `tests` falha com a mensagem do Playwright. O CI (`release.yml`) e a receita do sandbox (`.verbo/sandbox.yaml`) já o instalam.

```bash
pnpm install      # instala dependências, compila tools/quality e liga os hooks do git
pnpm dev          # roda em modo desenvolvimento (HMR)
pnpm dev:web      # a interface num navegador comum (modo web, abaixo)
pnpm check        # a rodada final: todos os gates de qualidade
pnpm test         # roda as specs e grava a baseline
pnpm test sync    # cria/atualiza as definições de teste
pnpm format       # formata tudo
pnpm build        # build de produção
pnpm build:linux  # empacota para Linux (AppImage)
pnpm build:win    # empacota para Windows (instalador), rodando no Windows
pnpm package:server  # empacota só o servidor, sem interface (Linux x64): dist/verbo-ade-server-<versão>-linux-x64.tar.gz
```

O `pnpm package:server` roda o `pnpm build` e o `build/server/pack.mjs`, que monta o pacote a partir do `out/main/server.js` e do `node_modules` do pnpm, confere-o, fecha-o com o `tar` do sistema e grava o `.sha256` ao lado. Ele só roda com o Node do `.node-version`, que é o que vai dentro do pacote. O que vai dentro, como instalar e o que não existe nele estão em [docs/servidor.md](servidor.md#servidor-sem-interface-headless).

## Modo web do renderer

`pnpm dev:web` abre a interface do app num navegador comum, sem a janela do Electron. É para conferir telas pelo navegador embutido do Verbo (as ferramentas `browser_*` dos agentes só abrem páginas web): a URL do renderer do `pnpm dev` sozinha não serve, porque a página não tem o `window.verbo` que o preload monta.

```
[navegador] web.html ── src/web.ts (window.verbo = bridgeOf(…), sobre WebSocket)
                │ ws://127.0.0.1:<WEB_PORT>/__verbo?token=…
                ▼
[vite dev] web.vite.config.mts ── src/main/web.ts (o gateway, no papel do processo principal)
                ├─ atende o que é do main: versões, janela, navegador embutido, atualizações
                └─ repassa o resto ──WebSocket (socket local)──▶ servidor do Verbo isolado
```

### Como subir

```bash
WEB_PORT=5180 \
VERBO_USER_DATA=/caminho/do/sandbox/user-data \
VERBO_CONFIG_DIR=/caminho/do/sandbox/config \
pnpm dev:web
```

- **As três variáveis são obrigatórias.** Sem qualquer uma, com um caminho relativo, ou apontando para as pastas do Verbo instalado (`~/.verbo-ade`, `~/.config/Verbo ADE`), ele não sobe e diz por quê. Num terminal aberto pelo Verbo instalado o `VERBO_CONFIG_DIR` dele vem herdado: troque-o (ou tire-o) antes.
- **O servidor é o mesmo que o app do sandbox usaria:** a pasta privada `${VERBO_USER_DATA}/private` (com o socket dentro) e a configuração `${VERBO_CONFIG_DIR}` (com o `server.lock`). Se já há um servidor nesse socket (o `pnpm dev` do mesmo sandbox subiu antes), ele conecta nele e o deixa no ar ao sair. Senão, o `electron-vite build` do começo do script compila o `out/main/server.js` desta cópia, e ele sobe esse servidor (pelo binário do Electron em modo Node, como o app) num grupo de processos só dele; ao sair (SIGTERM, SIGINT, SIGHUP ou o fim do processo), manda um SIGTERM a ele, que para por inteiro. Se o servidor cai com ele no ar, ele sobe outro.
- **A interface fica em `http://127.0.0.1:${WEB_PORT}/`** (porta fixa: ocupada é erro). O `GET /` responde 200 com a página (é o que o sandbox confere). Abra por `127.0.0.1`, não por `localhost`: o gateway só aceita essa origem.
- Ao subir, o Vite avisa de imports sem extensão (o carregador nativo do config). É só aviso: o config é carregado pelo carregador padrão.

### O que fica indisponível

O que no app é do processo principal é respondido pelo gateway, sem quebrar a interface:

| Operação                                        | No modo web                                                                        |
| ----------------------------------------------- | ---------------------------------------------------------------------------------- |
| `system:versions`                               | Valores fixos: `electron: 'modo web'`, `chrome: 'o do navegador'` e o Node do Vite |
| `window:minimize`, `maximize`, `close`, `state` | Não fazem nada; a janela nunca está maximizada                                     |
| `window:folder` (o diálogo de pasta)            | Recusado com `unavailable`                                                         |
| `browser:state`, `browser:place`                | Nenhuma aba                                                                        |
| `browser:open`, `select`, `close`, `go`         | Recusados com `unavailable`                                                        |
| `updates:state`, `updates:install`              | Atualização parada (`disabled`); instalar é recusado                               |
| `host:restart`                                  | Nunca repassado (`unknown-channel`): reiniciar o servidor é coisa do app           |

O modo web não se oferece ao servidor como piloto do navegador embutido (só a capacidade `events`), então os pedidos `browser_*` dos agentes nunca vêm para a página.

### Segurança

O servidor do Verbo abre shells; quem fala com ele manda na máquina. Por isso o gateway, tanto no servidor de desenvolvimento (`pnpm dev:web`) quanto no preview do build da medição de desempenho (`.verbo/desempenho/producao.sh`, veja [desempenho.md](desempenho.md)):

- só escuta em `127.0.0.1` (nunca na rede), na porta fixa do `WEB_PORT`;
- só aceita o upgrade no caminho `/__verbo` com o `Origin` da própria página (`http://127.0.0.1:<WEB_PORT>`), o `Host` dela (contra DNS rebinding) e o token aleatório desta execução, que vai na página (`<meta name="verbo-gateway">`) e muda a cada subida; o resto recebe 403. No preview, o token entra na página a cada requisição (o `transformIndexHtml` não roda lá);
- serve a página sem CORS (`cors: false`): outra origem não lê o token;
- confere cada chamada contra o contrato (o mesmo `dispatch` do main), e um canal fora dos contratos é recusado;
- só existe em desenvolvimento: `web.vite.config.mts`, `src/main/web.ts`, `src/renderer/web.html` e `src/renderer/src/web.ts` (com o instrumento de desempenho) não entram no `electron-vite build` nem no app empacotado: o `src` fica de fora do empacotamento, e o `electron-builder.yml` exclui também o `web.vite.config.mts`, o build do modo web (`out/web`, a pasta só dele que o `producao.sh` deixa em `out`) e os scripts e resultados da medição (`.verbo/desempenho/`).

## Página de apresentação

`site/index.html` é a página de apresentação do Verbo ADE: um arquivo só, com os estilos e o script dentro dele, sem build. Para ver, abra o arquivo no navegador.

- **A publicação:** o workflow `pages` (`.github/workflows/pages.yml`) publica a pasta `site/` no GitHub Pages, em `https://jpdovale.github.io/verbo-ade/`, quando ela muda na `main` (a página no ar é a da última versão publicada) ou à mão, pela aba Actions. Para ele funcionar, o Pages do repositório tem de estar ligado com a fonte "GitHub Actions" (Settings > Pages); o ambiente `github-pages` que o GitHub cria só aceita publicação a partir da `main`.
- **O que vem de fora:** o GSAP, o ScrollTrigger e o Lenis (a rolagem suave) e as fontes Geist vêm do jsDelivr, em versões fixas; os scripts têm a integridade conferida (`integrity`). Sem rede, ou para quem pede menos movimento, a página abre parada e inteira.
- **Os gates:** o Prettier formata o arquivo inteiro, com os estilos e o script (`pnpm format`). O oxlint, os tipos, o Knip e o jscpd não olham para dentro de um HTML: o script da página não passa por eles.
- **O app não a leva:** o `electron-builder.yml` deixa `site/` fora do pacote.
- **O que é cópia do app:** as cores (o tema Verbo Dark do `tokens.css`) e os keyframes dos olhos dos agentes (`eyes-study-*`, `eyes-focus-*`, `blink*`). Mudando lá, mude aqui.
- **O desenho:** a estrela do fundo, as estrelas dos agentes e o nome no rodapé são caracteres pintados num `<canvas>`. A estrela do fundo muda de lugar a cada capítulo, inteira, e a rolagem a move em paralaxe: o céu fica mais longe que a página, e sobe mais devagar que o texto.
