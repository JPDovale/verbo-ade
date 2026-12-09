# Verbo ADE

> _No princípio era o Verbo._ — e é pela palavra que os agentes trabalham.

Verbo ADE é uma **ADE (Agentic Development Environment)**: um ambiente de desenvolvimento
para o dia a dia de engenharia de software, com os agentes no centro do fluxo.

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

A arquitetura e as regras que a sustentam estão em [docs/qualidade.md](docs/qualidade.md); as pastas do usuário (agentes, contas, isolamento), em [docs/pastas-do-usuario.md](docs/pastas-do-usuario.md); o servidor (boot, rede, pareamento, VM), em [docs/servidor.md](docs/servidor.md); a branch base e os sandboxes dos projetos, em [docs/sandboxes.md](docs/sandboxes.md); o navegador embutido (a janela dele e as ferramentas `browser_*` dos agentes), em [docs/navegador.md](docs/navegador.md); o empacotamento e a atualização automática, em [docs/atualizacao.md](docs/atualizacao.md).

## Comandos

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

## Licença

O código é aberto sob a [Verbo ADE License](LICENSE), uma licença de código disponível:

- **Pode:** usar o Verbo ADE para qualquer fim, inclusive dentro de uma empresa e em trabalho pago; modificar e manter um fork interno.
- **Distribuindo uma versão modificada:** de graça, com o código-fonte inteiro público, sob esta mesma licença, dizendo que é uma modificação do Verbo ADE; tudo o que for distribuído (e toda contribuição enviada) pode ser incorporado ao projeto original.
- **Não pode:** vender o Verbo ADE ou uma versão modificada, cobrar pelo acesso a ele (como serviço também) ou apresentá-lo como obra própria, mesmo num fork interno.

Por proibir o uso comercial de versões modificadas, ela não é uma licença "open source" no sentido da OSI. O texto que vale é o do [LICENSE](LICENSE).
