# Empacotamento e atualização automática

O Verbo ADE sai em dois formatos, e os dois se atualizam sozinhos:

| Sistema | Formato                                  | Arquivo                             |
| ------- | ---------------------------------------- | ----------------------------------- |
| Linux   | AppImage                                 | `dist/verbo-ade-x86_64.AppImage`    |
| Windows | Instalador (NSIS, 1 clique, por usuário) | `dist/verbo-ade-<versão>-setup.exe` |

A configuração é o `electron-builder.yml`.

## Empacotar

```bash
pnpm build:linux   # o AppImage (no Linux)
pnpm build:win     # o instalador (no Windows)
```

Cada formato é gerado no próprio sistema: os CLIs dos provedores (Claude Code, Codex) e o `node-pty` são binários de cada sistema, e o `pnpm install` só traz os da máquina em que roda. Um instalador do Windows gerado no Linux sairia sem eles.

Junto com o pacote sai o índice que o app instalado consulta: `latest-linux.yml` ou `latest.yml`, com a versão, o arquivo e o hash dele.

## Publicar uma versão

1. Suba a `version` do `package.json` e faça o commit.
2. Crie a tag com a mesma versão e envie: `git tag v0.2.0 && git push origin v0.2.0`.
3. O fluxo `.github/workflows/release.yml` gera o AppImage (no Ubuntu) e o instalador (no Windows) e envia os dois, com os índices, para a release `v0.2.0` do GitHub.

O `publish` do `electron-builder.yml` diz de onde o app lê as versões e para onde elas vão: as releases do repositório. O repositório precisa ser público (ou o `publish` apontar para outro lugar: um servidor de arquivos com `provider: generic`, por exemplo), porque o app instalado baixa a versão nova sem credencial.

O repositório `JPDovale/verbo-ade` ainda não foi criado. Até lá nada se publica, e um app empacotado procura a versão, não acha e tenta de novo a cada 5 minutos, sem avisar ninguém. Para ligar: criar o repositório público com esse nome (ou acertar `owner` e `repo` no `publish`), apontar o `origin` para ele e enviar a primeira tag.

## Como o app se atualiza

O processo principal tem uma vigia (`src/main/modules/updates`): ela procura uma versão nova assim que o app abre e, depois, a cada 30 minutos (5, depois de uma procura que falhou). Achada uma, o download começa sozinho, em segundo plano.

Com a versão baixada, a barra de título ganha um botão verde, ao lado do uso das contas: clicar nele fecha o app, instala e o abre de novo, já na versão nova.

| Sistema | Quando a versão baixada entra                     |
| ------- | ------------------------------------------------- |
| Linux   | No clique do botão, ou sozinha quando o app fecha |
| Windows | Só no clique do botão                             |

A diferença é o servidor. No Linux a atualização troca o arquivo do AppImage, e o servidor continua rodando do AppImage antigo. No Windows o instalador precisa fechar tudo o que roda do executável, o servidor também: por isso ele só roda quando a pessoa pede, e o app, ao voltar, sobe o servidor de novo, que retoma os turnos interrompidos ([servidor.md](servidor.md)).

Depois da atualização, a interface vê que o servidor roda um código mais velho que o dela e pede o reinício dele, que só acontece sem turno rodando.

O app só se atualiza quando foi instalado por um desses dois formatos. Em desenvolvimento (`pnpm dev`), no Linux fora de um AppImage e no macOS, a vigia fica desligada e o botão nunca aparece.

## O ícone na barra de tarefas

- **Windows:** o instalador cria os atalhos (menu Iniciar e área de trabalho) com o ícone do app (`build/icon.png`).
- **Linux:** um AppImage não se instala, e sem um atalho o sistema não sabe de quem é a janela (a barra mostra um ícone genérico). Ao abrir, o app cria ou conserta o atalho `~/.local/share/applications/verbo-ade.desktop`, com o ícone em `~/.local/share/icons`, apontando para o AppImage de onde está rodando. O nome do atalho é o `desktopName` do `package.json`, o mesmo que a janela informa ao sistema. Apagado o AppImage, o atalho some do menu.
- **Linux, em desenvolvimento (`pnpm dev`):** o app também não está instalado, e faz o mesmo com outro nome: a janela se informa como `verbo-ade-dev` e o atalho é o `verbo-ade-dev.desktop` ("Verbo ADE (dev)"), apontando para o Electron e a pasta do projeto. Os nomes são separados para o atalho de desenvolvimento nunca dar ícone à janela do app instalado: se o AppImage não criar o seu, a falta aparece.

O AppImage não leva a versão no nome para a atualização trocar o arquivo no lugar: o atalho e o serviço do servidor continuam apontando para o mesmo caminho.

## Limites

- **Sem assinatura de código:** no Windows, o SmartScreen avisa na primeira instalação, e a atualização não confere quem assinou o instalador (só o hash do índice).
- **macOS:** o app não se atualiza sozinho (a atualização lá exige o app assinado).
