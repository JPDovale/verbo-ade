# Desempenho da interface

Como medir o desempenho da interface (o renderer, `src/renderer/src`) de um jeito repetível: a mesma carga, o mesmo build, os mesmos cenários e a mesma estatística, antes e depois de uma mudança. Nada aqui entra no app: o instrumento só existe no modo web (`src/renderer/src/web.ts`), os scripts ficam em `.verbo/desempenho/` e o build medido sai em `out/web`.

## A máquina e a carga

- **A máquina** de cada coleta vai no resultado: o processador, os núcleos, a memória e a carga do sistema (`loadavg`) no começo e no fim. Antes e depois se comparam na mesma máquina; com outros processos pesados no ar (outras tarefas, testes), a carga do sistema sobe e os tempos pioram junto: compare só coletas com carga parecida, e prefira as contagens (commits, renders, nós, chamadas), que não dependem dela.
- **O navegador** é um Chrome sem janela (`--headless=new`), com perfil novo e temporário a cada coleta, janela de 1280×800 e escala 1. O navegador embutido do Verbo serve para olhar, não para medir: ele é dividido com as outras conversas, e fora da tela não desenha quadros (sem `requestAnimationFrame`, sem FCP), o que zera ou estica os tempos. Os cenários precisam do Google Chrome (`google-chrome` no PATH) ou de `CHROME=<binário>` apontando para outro Chrome ou Chromium.
- **A carga** é a do `.verbo/desempenho/carga.sh`, sintética e determinística (sem aleatoriedade, com datas fixas), nas pastas do sandbox (`VERBO_CONFIG_DIR` e `VERBO_USER_DATA`, só dentro de `/tmp/vsb-*`, conferidas pelo caminho real):
  - 5 projetos, cada um um repositório git com `.verbo/verbo.yaml` e um commit de autor e data fixos, em `/tmp/vsb-<id>/projetos/`, abertos no `projects.yaml` da pasta privada;
  - 40 chats em `chats/<id>/` (`chat.md` e `messages.jsonl`, no formato de [pastas-do-usuario.md](pastas-do-usuario.md#chats)): 10 na pasta pessoal e 6 em cada projeto, cada um com 2 turnos;
  - um deles, o “Chat longo (2.000 eventos)”, com 200 turnos de 10 eventos: `user`, `reasoning`, três `tool` com o `result`, um `text` em Markdown (título, lista, bloco de código e tabela) e o `end`.

  Ela apaga a carga de antes e a recria (duas rodadas dão os mesmos arquivos e os mesmos commits), não precisa de conta de provedor e só roda com o servidor do sandbox parado.

## Como subir

As três variáveis são as do `pnpm dev:web` (veja [desenvolvimento.md](desenvolvimento.md#modo-web-do-renderer)), com as mesmas recusas. Num sandbox do Verbo, use as do sandbox: a porta reservada dele (`WEB_PORT`) e as pastas `/tmp/vsb-<id>/app` e `/tmp/vsb-<id>/verbo`, com o sandbox parado (a interface de produção ocupa a mesma porta).

- **A coleta inteira**, um comando: `WEB_PORT=… VERBO_USER_DATA=… VERBO_CONFIG_DIR=… bash .verbo/desempenho/medir.sh <saida.json>`. Ele roda a carga, sobe a interface de produção, roda os cenários e para tudo no fim.
- **Só o chat longo**: `CENARIOS=longo` no mesmo comando roda só a troca curto → longo (10) e o chat longo aberto, com o mesmo aquecimento da coleta inteira até ali, para medir de novo só essas linhas (por exemplo, depois de mexer na lista da conversa).
- **A interface de produção** sozinha (para olhar): `bash .verbo/desempenho/producao.sh`, com as mesmas variáveis. Ele roda o `electron-vite build` (o app, com o servidor que o gateway sobe), o `vite build --config web.vite.config.mts` (a página do modo web, em `out/web`, sem minificar, como o renderer do app) e o `vite preview` com a mesma config, que serve `out/web` em `http://127.0.0.1:${WEB_PORT}/` com o gateway do modo web e as mesmas proteções (abaixo).
- **O `pnpm dev:web`**, para ver um componente a mais ou a menos: o sandbox só com a interface web (`WEB_PORT`), nunca com a janela do Electron. O instrumento é o mesmo; os cenários rodam igual (`node .verbo/desempenho/cenarios.mjs http://127.0.0.1:${WEB_PORT}/ <saida.json>`), mas os tempos do modo de desenvolvimento não valem como medida.
- **Os bundles**: `bash .verbo/desempenho/bundles.sh` roda o `electron-vite build` e lista `out/renderer/assets` (o que o app leva), cada arquivo com o tamanho cru e com gzip (nível 9), os totais de JS e de CSS, os chunks e o maior chunk.

## O instrumento

`src/renderer/src/web.ts` (só o modo web; o `electron-vite build` do app não o leva) põe em `window.__verboPerf` duas funções: `read()` devolve as leituras desde o último `reset()` (ou desde o início da página), e `reset()` as zera. Ele registra:

- **Cada commit do React:** o instante, quantos componentes de função renderam (montagem ou atualização) e as raízes (os que renderam sem um ancestral que rendeu: de onde a atualização partiu), além das contagens por componente, pelo nome. O instrumento lê a árvore no `onCommitFiberRoot` do hook do DevTools, como o próprio DevTools: um commit é contado uma vez, sem a dupla invocação do StrictMode. Também guarda o instante do quadro seguinte a cada commit (o primeiro `requestAnimationFrame` depois dele).
  - **No `dev:web`**, o preâmbulo do Fast Refresh já instalou o hook: o instrumento encadeia o `onCommitFiberRoot` dele, sem substituí-lo, e o Fast Refresh segue funcionando.
  - **Em produção**, não há hook: o instrumento cria um mínimo antes de o `react-dom` carregar (a página carrega o `web.ts` antes do `main.tsx`, e o build de um chunk só mantém a ordem). O build não é minificado (como o do app), então os nomes dos componentes valem também ali.
- **As long tasks** desde o início da página.
- **Cada chamada da ponte**, pelo canal, e **cada evento recebido**, pelo canal.
- **Os eventos de entrada** (Event Timing, a partir de 16 ms), o FCP e o LCP.

Os cenários não precisam de nada além disso: `.verbo/desempenho/pagina.mjs` é o lado da página (injetado a cada carga, ele lê o `__verboPerf`), e `.verbo/desempenho/cenarios.mjs` conduz o Chrome pelo protocolo do DevTools. As mesmas leituras dá para fazer à mão pelo navegador do Verbo (`browser_evaluate` com `__verboPerf.read()`), com a aba à mostra.

## Os cenários e as repetições

Antes de cada carga, o `localStorage` (onde a interface guarda as janelas abertas) é limpo: toda carga começa do mesmo estado. “Assentar” é esperar 2 s sem commits do app; os commits que só renderam a partir da barra de status (`StatusBarComponent`, que relê o uso da máquina a cada 2 s, pelo relógio de `app.timers`) não contam.

| #   | Cenário                     | Repetições                                | Leituras                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | --------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Bundles                     | 1 (o build é determinístico)              | JS e CSS crus e com gzip, chunks, maior chunk (`bundles.sh`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2   | Carregamento                | 1 de aquecimento e 5 cargas               | FCP e LCP; o tempo até assentar (o último commit antes de 2 s sem commits); long tasks (quantidade e soma); commits; chamadas à ponte (total e por operação)                                                                                                                                                                                                                                                                                                                                                                                  |
| 3   | Troca de chat e de contexto | 10 de cada                                | Do clique até o quadro seguinte ao último commit: o tempo, os commits, os componentes renderizados (e quais), as long tasks e as chamadas. Curto → curto: com o “Chat pessoal 09” aberto, abre o “Chat pessoal 08” (e o fecha depois). Curto → longo: abre o “Chat longo” (e o fecha). Contexto: vai ao “Projeto 1” (e volta ao “Personal”)                                                                                                                                                                                                   |
| 4   | Digitação no composer       | 100 teclas, uma a cada 100 ms, texto fixo | A duração de cada `keydown` pelo Event Timing (`durationThreshold: 16`); os componentes por tecla; o tempo de CPU da página                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 5   | Chat longo aberto           | 1                                         | Nós no DOM e heap usado (`performance.memory`, depois de uma coleta de lixo), com o “Chat pessoal 09” e o longo abertos; long tasks e tempo ao rolar até o topo (800 px por quadro, seguindo enquanto o conteúdo de cima cresce ou a lista ainda tem itens escondidos, até 120 quadros parados no topo: a TailList revela os de cima ao subir e mantém o lugar, inclusive com a rolagem em 0, onde o navegador não ancora; cada passo vem depois de um gesto simulado, a roda para cima, porque o chat só solta o fim com um gesto da pessoa) |
| 6   | Ociosidade                  | 60 s com a interface parada               | Commits, renders por componente, chamadas e eventos (polling e assinaturas em excesso) e o tempo de CPU da página (`Performance.getMetrics`: tarefas, script, layout e estilo)                                                                                                                                                                                                                                                                                                                                                                |
| 7   | Streaming de resposta       | não medido                                | Sem provedor, nada grava no `messages.jsonl` pelo servidor, e o servidor não observa o arquivo: nenhum `chats:recorded` chega                                                                                                                                                                                                                                                                                                                                                                                                                 |

## A estatística

- **Carregamento e trocas:** a mediana das repetições (a de baixo, quando são pares: a 5ª de 10), de cada número separadamente. O JSON da coleta guarda cada repetição, para ver a dispersão.
- **Digitação:** cada uma das 100 teclas entra na amostra. As que o Event Timing não registrou (abaixo de 16 ms) contam como “< 16 ms” e ficam abaixo de todas as registradas. A mediana (a 50ª) e o p95 (a 95ª) saem dessa amostra de 100; se caírem numa tecla não registrada, valem “< 16 ms”. Também conta quantas passaram de 16 ms e de 50 ms. O Event Timing arredonda as durações para múltiplos de 8 ms.
- **Comparação:** antes e depois com o mesmo método, a mesma carga, as mesmas repetições e a mesma máquina. Sem meta numérica: a tabela traz o antes, o depois e a diferença.
- **O ruído da máquina:** os tempos variam muito com a carga do sistema (com outras tarefas rodando, a mesma coleta já deu o dobro de um tempo para o outro). Para comparar tempos, colete também o antes, intercalado com o depois, e só leia como diferença o que se repete em todas as coletas. As contagens (commits, componentes, nós, chamadas) não dependem da carga. O antes vem de uma worktree solta do commit de antes (que já precisa ter o instrumento: `ef654d3` em diante), com os scripts desta versão copiados por cima, porque os de lá podem ser mais antigos (em `ef654d3`: sem `CENARIOS=longo`, sem a rolagem até o topo que segue a lista e sem parar o servidor que fica no ar):

  ```bash
  git worktree add --detach /tmp/desempenho-antes <commit de antes>
  cp .verbo/desempenho/{carga.sh,carga.mjs,bundles.sh,producao.sh,medir.sh,cenarios.mjs,pagina.mjs} /tmp/desempenho-antes/.verbo/desempenho/
  cd /tmp/desempenho-antes && pnpm install
  WEB_PORT=… VERBO_USER_DATA=… VERBO_CONFIG_DIR=… bash .verbo/desempenho/medir.sh <saida.json>
  ```

  Cada resultado diz de onde veio, em `codigo`: o commit medido, se a árvore estava limpa e o que estava mudado (numa worktree assim, os scripts copiados).

- **Teclas:** a duração do Event Timing vai até o quadro apresentado, então inclui a espera pelo compositor do navegador; sem long animation frames nas teclas, o que passa de 16 ms é dessa espera, não do app (a comparação que vale é a dos componentes por tecla).

## O alcance do modo web

- **“Requisições/IPC” mede** cada chamada que atravessa `window.verbo` e cada evento recebido: é o mesmo conjunto que no app vira IPC, então as contagens valem.
- **Ficam de fora:** o custo do IPC do Electron e do repasse do main ao servidor; a latência real (aqui ela passa pelo WebSocket do gateway); a janela, a GPU e o navegador embutido; e as operações que o gateway responde sozinho ([desenvolvimento.md](desenvolvimento.md#o-que-fica-indisponível)).

## Os resultados

Cada coleta registrada fica em `.verbo/desempenho/resultados/` (o JSON do `medir.sh`, com a máquina, o resumo e cada repetição, e a saída do `bundles.sh`): a coleta antes das otimizações (`antes.json`, sobre o commit da instrumentação), a coleta depois (`depois.json`) as coletas de controle, intercaladas (`antes-controle-<n>.json`, do commit da instrumentação, e `depois-<n>.json`), e as do chat longo depois da correção da rolagem no topo (`longo-depois.json` e `longo-depois-2.json`, intercaladas com `longo-antes.json`, do commit da instrumentação, com `CENARIOS=longo`). De onde veio cada uma (os arquivos de antes do campo `codigo`). Os commits citados aqui e no campo `codigo` (`ef654d3`, `03241ea`, `2c221dd`, `766ecd4`) são os do pull request #15, que entrou na `features` num commit só: eles continuam no GitHub, e `git fetch origin pull/15/head` os traz para uma worktree solta.

De onde veio cada uma:

- `antes.json`: o commit da instrumentação, com os scripts dele.
- `antes-controle-1` a `3`: uma worktree de `ef654d3` com os scripts dele (o cenário 5 de então para no primeiro topo, o que no build de antes, que monta tudo, dá o mesmo).
- `antes-controle-4`: a mesma worktree, com o `pagina.mjs` e o `medir.sh` de `03241ea` copiados por cima.
- `longo-antes`: a mesma worktree, com o `pagina.mjs`, o `cenarios.mjs` e o `medir.sh` de `2c221dd` copiados por cima.
- `depois.json` e `depois-2.json`: o código de `766ecd4`. A linha “rolar até o topo” deles não vale: o cenário 5 parava no primeiro topo, antes de a lista revelar o resto, e a TailList ainda não mantinha o lugar no topo. A linha certa do chat longo é a dos `longo-*.json`.
