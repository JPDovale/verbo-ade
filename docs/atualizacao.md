# Empacotamento e atualização automática

O Verbo ADE sai em dois formatos, e os dois se atualizam sozinhos:

| Sistema | Formato                                  | Arquivo                             |
| ------- | ---------------------------------------- | ----------------------------------- |
| Linux   | AppImage                                 | `dist/verbo-ade-x86_64.AppImage`    |
| Windows | Instalador (NSIS, 1 clique, por usuário) | `dist/verbo-ade-<versão>-setup.exe` |

A configuração é o `electron-builder.yml`.

## Empacotar

Quem empacota é o CI, na publicação (abaixo). Para conferir um pacote na própria máquina:

```bash
pnpm build:linux   # o AppImage (no Linux)
pnpm build:win     # o instalador (no Windows)
```

Cada formato é gerado no próprio sistema: os CLIs dos provedores (Claude Code, Codex) e o `node-pty` são binários de cada sistema, e o `pnpm install` só traz os da máquina em que roda. Um instalador do Windows gerado no Linux sairia sem eles. O AppImage sai do Ubuntu 22.04: o `node-pty` compilado lá exige a glibc dele (2.35) ou mais nova.

Junto com o pacote sai o índice que o app instalado consulta: `latest-linux.yml` ou `latest.yml`, com a versão, o arquivo e o hash dele.

## Publicar uma versão

1. Suba a `version` do `package.json` e escreva, no topo do `CHANGELOG.md`, a seção dela, em inglês (`## 0.0.3 — AAAA-MM-DD`, com o que mudou para quem usa o app; o changelog inteiro é em inglês, como as mensagens de commit). Sem a seção, os gates reprovam: a versão mais nova do changelog tem de ser a do `package.json`, com data e texto (`use-changelog.hook.business.unit.spec.ts`).
2. Faça o commit, crie a tag com a mesma versão e envie: `git tag v0.0.3 && git push origin main v0.0.3`.
3. O fluxo `.github/workflows/release.yml`:
   1. confere que a tag é a versão do `package.json` e roda `pnpm check --full`;
   2. gera o AppImage e o pacote só do servidor (no Ubuntu 22.04) e o instalador (no Windows), sem publicar nada;
   3. cria a release `v0.0.3`, de uma vez, com os arquivos e os índices, e com a seção da versão no `CHANGELOG.md` como notas. Uma release aparece com tudo dentro: nenhum app acha um índice que aponta para um arquivo que ainda não subiu.

O `CHANGELOG.md` vai no pacote do app: a página **Novidades** das Configurações mostra cada versão num cartão, com a que está rodando marcada (`src/renderer/src/modules/settings/components/changelog.component.tsx`).

O instalador do Windows ainda não foi testado: se ele falhar, a versão sai sem ele. O AppImage ou o pacote do servidor falhando, nada sai.

O pacote só do servidor (`verbo-ade-server-<versão>-linux-x64.tar.gz`, do `pnpm package:server`) é para uma máquina remota, sem interface: ele não tem índice nem se atualiza sozinho, e instala-se pelo `install.sh` que vem dentro ([servidor.md](servidor.md#servidor-sem-interface-headless)). Depois de instalado, ele fica na versão da interface que se conecta a ele: ela pede a dela, e ele baixa o pacote dessa versão desta mesma release ([abaixo](#o-servidor-sem-interface-acompanha-a-interface)). A release leva junto o `.sha256` dele, para quem baixa (e para o servidor) conferir com `sha256sum -c`. O job que o gera só lê o repositório (`contents: read`, sem deixar o token no `.git/config`).

O `publish` do `electron-builder.yml` diz de onde o app lê as versões, e o fluxo cria a release nesse mesmo repositório. Ele precisa ser público, porque o app instalado baixa a versão nova sem credencial. Com o código num repositório privado, as releases vão para outro, público e só delas: `owner`/`repo` do `publish` apontam para ele, que precisa de um primeiro commit (a tag nasce nele), e o segredo `RELEASE_TOKEN` do repositório do código dá ao CI acesso de escrita a ele.

A release sai como uma release comum, nunca como pré-lançamento: o app só enxerga a última release comum.

## Como o app se atualiza

O processo principal tem uma vigia (`src/main/modules/updates`): ela procura uma versão nova assim que o app abre e, depois, a cada 30 minutos (5, depois de uma procura que falhou). Achada uma, o download começa sozinho, em segundo plano.

Com a versão baixada, a barra de título ganha um botão verde, junto dos botões da janela (minimizar, maximizar, fechar): clicar nele fecha o app, instala e o abre de novo, já na versão nova.

| Sistema | Quando a versão baixada entra                     |
| ------- | ------------------------------------------------- |
| Linux   | No clique do botão, ou sozinha quando o app fecha |
| Windows | Só no clique do botão                             |

A diferença é o servidor. No Linux a atualização troca o arquivo do AppImage, e o servidor continua rodando do AppImage antigo. No Windows o instalador precisa fechar tudo o que roda do executável, o servidor também: por isso ele só roda quando a pessoa pede, e o app, ao voltar, sobe o servidor de novo, que retoma os turnos interrompidos ([servidor.md](servidor.md)).

### O servidor depois da atualização

A interface e o servidor saem do mesmo pacote, mas o servidor roda à parte (como serviço do sistema) e pode continuar com o código velho depois que a interface foi trocada. Ao conectar, a interface compara o `build` do servidor (a versão e o resumo do conteúdo do `server.js`, `buildPrint` em `src/shared/kernel/fingerprint.ts`; a data do arquivo não serve, porque dentro do asar de um AppImage ela muda a cada execução) com o do código que ela trouxe (`src/main/modules/server/services/connect.service.ts`):

| O que a interface encontra                      | O que ela faz                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O mesmo `build`                                 | Nada: segue.                                                                                                                                                                                                                                                                                                                                  |
| Outro `build`, sem turno rodando                | Pede `host:restart`. O servidor sai com o código 75, e o serviço do sistema o sobe de novo pelo mesmo caminho do AppImage, já com o arquivo novo. A interface espera a saída pelo sinal (a conexão cai; o teto de 10 s é só de segurança) e não reconecta à mão: a conexão volta sozinha, e as chamadas feitas enquanto isso esperam por ela. |
| Outro `build`, com turno rodando ou esperando   | Pede de novo a cada minuto, até o servidor aceitar. Enquanto isso, a interface conversa com o servidor velho (o protocolo é o mesmo).                                                                                                                                                                                                         |
| O servidor volta do reinício com o mesmo código | O serviço aponta para outro executável (o AppImage mudou de lugar): ela instala o serviço de novo, com o caminho dela, e o servidor sobe com o código novo.                                                                                                                                                                                   |
| Outro protocolo (`protocol-mismatch`)           | O servidor velho não atende nem o pedido de reinício: ela instala o serviço de novo na hora. Os turnos interrompidos são retomados pelo servidor novo ([servidor.md](servidor.md)).                                                                                                                                                           |

Para a interface e o servidor de versões diferentes conversarem durante essa troca, o protocolo (`PROTOCOL` em `src/shared/schemas/wire.schema.ts`) é uma faixa: uma versão nova que só acrescenta canais mantém o mínimo antigo. Ele só sobe o mínimo quando uma ponta deixa mesmo de entender a outra, e aí vale a última linha da tabela. Os arquivos salvos (`~/.verbo-ade`, a pasta privada) passam pelas migrações de `src/shared/kernel/stored.ts`: um arquivo velho é migrado na leitura, e um campo de uma versão mais nova é ignorado.

Ao subir, o servidor regrava o serviço do sistema com a definição da versão dele quando o serviço instalado roda o mesmo executável e o resto mudou (`RefreshService`, `ServicesProvider.refresh`): uma versão nova que muda a unidade chega pela atualização comum, e vale do próximo reinício em diante. O app em desenvolvimento roda outro executável e não toma o serviço do app instalado. Um servidor de desenvolvimento subido de um terminal ou de um sandbox do app instalado herda dele o `APPIMAGE` sem rodar do AppImage: o servidor só o toma como seu quando roda de dentro da montagem (`APPDIR`, em `src/server/shared/config/env.ts`). Antes disso, esse servidor regravava a unidade com as pastas do sandbox, e o servidor reiniciado pela atualização subia no socket do sandbox: a interface só o achava com o `revive`, umas 20 s depois (o segundo reinício).

### O servidor dentro do AppImage

Enquanto o serviço sobe o servidor de novo (`RestartSec=2`, mais a montagem do AppImage), a interface só espera. A conexão tenta voltar com esperas que crescem de 250 ms até 1 s (`src/main/shared/providers/link/adapters/websocket.adapter.ts`): o servidor que volta é achado em até 1 s depois de aceitar conexões. Ela sobe o servidor por conta própria depois de umas 20 s sem ele (21 tentativas, `SERVICE_REVIVE_AFTER` em `src/main/index.ts`), reinstalando o serviço (`launcher.revive`). Depois do reinício de uma atualização, a interface espera o servidor novo enquanto a conexão ainda tenta voltar, até um teto (três vezes a espera de uma chamada, 45 s) que cobre a janela do `revive` e a subida: uma subida lenta não encerra a atualização sem conferir o `build`. Enquanto isso, a tela mostra o esboço de carregamento, não um erro; passado o mesmo teto sem o servidor (48 tentativas, `GIVE_UP_AFTER`), a conexão desiste de esperar e a tela mostra o erro ([servidor.md](servidor.md)). Um servidor solto subido antes tomaria o lock da pasta de configuração, e o do serviço sairia em ciclo. Se mesmo assim isso acontecer, o servidor que acha o lock com outro dono sai com o código 73, que a unidade não repete (`RestartPreventExitStatus=73`).

Na parada, só o servidor recebe o SIGTERM (`KillMode=mixed`): o processo que serve a montagem do AppImage fica até ele sair. Derrubados juntos, o código mapeado do servidor sumia no meio do encerramento, e ele caía com SIGBUS. Depois que o servidor sai, o systemd derruba o resto, e a montagem fica morta em `/tmp`: na subida seguinte o servidor desmonta as mortas deste AppImage (`fuse.<nome do arquivo>` no `/proc/self/mountinfo`, as que dão `ENOTCONN`) com `fusermount -u -z` (`src/server/shared/providers/mounts`). Num servidor sem reboot, elas não se acumulam.

O serviço do sistema roda o AppImage em modo Node (`ELECTRON_RUN_AS_NODE=1`), e não o script, cujo caminho muda a cada montagem: `verbo-ade-x86_64.AppImage -e <boot> -- --no-sandbox serve` (`src/shared/kernel/appimage.ts`). Os binários que o servidor roda (o Claude Code e o Codex dos SDKs, os launchers dos sandboxes) ficam fora do asar (`asarUnpack`), e o caminho deles passa por `unpacked` (`src/shared/kernel/asar.ts`): o sistema não executa nada de dentro do asar. O `--no-sandbox` está ali por causa do `AppRun` do AppImage: num sistema que não deixa criar user namespaces (o padrão do Ubuntu 24.04 em diante), ele põe `--no-sandbox` à frente dos argumentos, e o binário em modo Node recusa a opção e sai (`bad option`). Achando-o já na linha, o `AppRun` não põe outro, e depois do `--` o Node o entrega ao servidor, que o ignora.

O app só se atualiza quando foi instalado por um desses dois formatos. Em desenvolvimento (`pnpm dev`), no Linux fora de um AppImage e no macOS, a vigia fica desligada e o botão nunca aparece.

### Reproduzir a atualização na máquina

Sem publicar release: dois pacotes, N e N+1, com o `publish` sobrescrito na linha de comando para um feed `generic` local, e um servidor HTTP que serve o `latest-linux.yml` e o AppImage N+1.

```bash
FEED='-c.publish.provider=generic -c.publish.url=http://127.0.0.1:8123/'
pnpm build && pnpm exec electron-builder --linux $FEED -c.directories.output=/tmp/verbo-n
# suba a `version` do package.json (sem commitar) e gere o N+1
pnpm build && pnpm exec electron-builder --linux $FEED -c.directories.output=/tmp/verbo-n1
python3 -m http.server 8123 --bind 127.0.0.1 --directory /tmp/verbo-n1
```

Rode o AppImage N do terminal (o stdout do processo principal) e clique no botão verde quando ele aparecer. As fases saem do stdout, de `journalctl --user -u verbo-ade`, de `<pasta privada>/logs/server.log` e do console da janela. A unidade do serviço tem um nome só (`verbo-ade.service`): numa máquina com o app instalado em uso, o pacote de teste reinstala o serviço de verdade. Rode numa máquina (ou num usuário) à parte.

### O servidor sem interface acompanha a interface

O servidor sem interface de uma máquina remota não procura versão nenhuma: quem pede é a interface que se conecta, a versão dela, mais nova ou mais velha ([servidor.md](servidor.md#a-versão-do-servidor-de-lá)). Ele baixa o pacote dessa versão da release (a URL base vem do `package.json` do pacote instalado, `releases`), confere o `.sha256`, instala ao lado com o `install.sh --stage` do pacote (troca o `current`, sem root e sem mexer na unidade) e espera a interface pedir o reinício (`host:restart`), o mesmo da tabela acima: só sem turno rodando ou esperando a pessoa, e de novo a cada minuto até ele aceitar. O systemd sobe o servidor pelo `current`, já na versão nova. Ficam na pasta, no máximo, a versão nova e a de antes.

A interface de desenvolvimento (`pnpm dev`) não pede nada a ninguém: a remota aparece como `unavailable`, com o aviso de versão. Um servidor 0.0.7 não tem a operação: a remota aparece como `manual`, e o primeiro salto é à mão, pelo `install.sh` do pacote novo (ele também regrava a unidade antiga, que apontava para a pasta da versão, para o `current`).

#### Reproduzir

Sem publicar release: dois pacotes do servidor, N e N+1, com `releases` apontando para um servidor HTTP local (`VERBO_RELEASES_URL`, só para isso), e o N instalado num usuário (ou numa máquina) à parte.

```bash
export VERBO_RELEASES_URL=http://127.0.0.1:8765/releases
pnpm package:server                                     # N
# suba a `version` do package.json (sem commitar) e gere o N+1
pnpm package:server                                     # N+1
mkdir -p /tmp/releases/releases/v<N+1>
cp dist/verbo-ade-server-<N+1>-linux-x64.tar.gz* /tmp/releases/releases/v<N+1>/
python3 -m http.server 8765 --bind 127.0.0.1 --directory /tmp/releases
```

No outro usuário, instale o N (`tar -xzf` e `./verbo-ade-server/install.sh`) e ligue a máquina a uma interface N+1 (Configurações → Máquinas). A lista de máquinas mostra o download, a instalação e a espera pelo reinício; o servidor volta na N+1 (`host:status`), e `~/.local/share/verbo-ade-server` fica com as duas versões. Para ver a falha, troque o `.sha256` servido por outro: a remota fica `failed` (`checksum-mismatch`), o `current` continua no N, e ela segue em uso. Com um turno rodando na remota, o reinício espera ele acabar. A interface que sincroniza não pode ser a de desenvolvimento: use o AppImage N+1 (o "Reproduzir a atualização na máquina", acima, gera um).

## O ícone na barra de tarefas

- **Windows:** o instalador cria os atalhos (menu Iniciar e área de trabalho) com o ícone do app (`build/icon.png`).
- **Linux:** um AppImage não se instala, e sem um atalho o sistema não sabe de quem é a janela (a barra mostra um ícone genérico). Ao abrir, o app cria ou conserta o atalho `~/.local/share/applications/verbo-ade.desktop`, com o ícone em `~/.local/share/icons`, apontando para o AppImage de onde está rodando. O nome do atalho é o `desktopName` do `package.json`, o mesmo que a janela informa ao sistema. Apagado o AppImage, o atalho some do menu. Integrado por uma ferramenta como o Gear Lever ou o AppImageLauncher (que põe `DESKTOPINTEGRATION` no atalho dela), o app grava o seu com `NoDisplay=true`: o menu fica com o atalho da ferramenta, e o nosso só dá o ícone à janela.
- **Linux, em desenvolvimento (`pnpm dev`):** o app também não está instalado, e faz o mesmo com outro nome: a janela se informa como `verbo-ade-dev` e o atalho é o `verbo-ade-dev.desktop` ("Verbo ADE (dev)"), apontando para o Electron e a pasta do projeto. Os nomes são separados para o atalho de desenvolvimento nunca dar ícone à janela do app instalado: se o AppImage não criar o seu, a falta aparece.

O AppImage não leva a versão no nome para a atualização trocar o arquivo no lugar: o atalho e o serviço do servidor continuam apontando para o mesmo caminho.

## Limites

- **Sem assinatura de código:** no Windows, o SmartScreen avisa na primeira instalação, e a atualização não confere quem assinou o instalador (só o hash do índice).
- **macOS:** o app não se atualiza sozinho (a atualização lá exige o app assinado).
