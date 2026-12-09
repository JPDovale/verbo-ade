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
```

A arquitetura e as regras que a sustentam estão em [docs/qualidade.md](qualidade.md); as pastas do usuário (agentes, contas, isolamento), em [docs/pastas-do-usuario.md](pastas-do-usuario.md); o servidor (boot, rede, pareamento, VM), em [docs/servidor.md](servidor.md); a branch base e os sandboxes dos projetos, em [docs/sandboxes.md](sandboxes.md); o navegador embutido (a janela dele e as ferramentas `browser_*` dos agentes), em [docs/navegador.md](navegador.md); o empacotamento e a atualização automática, em [docs/atualizacao.md](atualizacao.md).

## Comandos

O Node do projeto é o do `.node-version`: o CI usa exatamente ele, porque algumas specs conferem mensagens de erro do próprio Node. Ao trocar de Node, troque o arquivo junto.

```bash
pnpm install      # instala dependências, compila tools/quality e liga os hooks do git
pnpm dev          # roda em modo desenvolvimento (HMR)
pnpm check        # a rodada final: todos os gates de qualidade
pnpm test         # roda as specs e grava a baseline
pnpm test sync    # cria/atualiza as definições de teste
pnpm format       # formata tudo
pnpm build        # build de produção
pnpm build:linux  # empacota para Linux (AppImage)
pnpm build:win    # empacota para Windows (instalador), rodando no Windows
```
