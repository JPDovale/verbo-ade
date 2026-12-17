# Qualidade do Verbo ADE

O Verbo ADE cobra de si mesmo estrutura, tipos, lint, formatação, código morto, duplicação, testes e uma política de diff. **Não existe legado nem baseline de violações:** todo gate começa em zero e fica em zero. A régua é a mesma do Trellis, adaptada aos três processos do Electron e ao servidor (Node puro).

## Gates

`pnpm check` roda todos os gates; `pnpm check <gate…>` roda só os citados. Os gates não rodam a cada commit: `pnpm check` é a rodada final, antes de entregar (abrir o PR, fechar a tarefa).

### O que roda em cada alteração

A régua é sempre a mesma; o que muda é o quanto dela precisa rodar para uma alteração:

- **Gates estáticos em paralelo e com cache:** structure, types, lint, format, dead-code, duplication e diff rodam ao mesmo tempo; o tsc é incremental, e o Prettier e o Knip guardam o que já conferiram (`.quality/cache`, fora do git).
- **Só o pacote afetado:** uma alteração só no app não roda as specs de `tools/quality`, e vice-versa. Mudar uma config compartilhada (`package.json`, lockfile, `tsconfig.base.json`, `.quality/quality.json`) ou a config de um pacote roda tudo.
- **Só as specs relacionadas:** dentro do pacote afetado, o Vitest roda as specs que dependem (pelo grafo de imports) dos arquivos alterados: os do diff contra HEAD (staged e não staged) e, com `--base <ref>`, os da branch desde que saiu da base. `pnpm check --full` (e o CI, quando existir) roda a suíte inteira. As regras das specs, as definições e a baseline são sempre conferidas por inteiro: são estáticas.

| Gate          | O que cobra                                                                                                                    | Ferramenta               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------ |
| `structure`   | As regras `VERBO-S…` (abaixo), sobre o app e sobre `tools/quality`                                                             | `tools/quality`          |
| `types`       | `tsc` do main/preload/shared, do renderer, da ferramenta e das specs                                                           | TypeScript               |
| `lint`        | `.oxlintrc.json`: `correctness` e `suspicious`, sem `any`, sem `!`, sem export default, sem `console`, e os limites de tamanho | oxlint                   |
| `format`      | `.prettierrc.json`                                                                                                             | Prettier                 |
| `dead-code`   | Arquivos, exports e dependências sem uso, em duas passadas: sem as specs (o que só uma spec usa é código morto) e com elas     | Knip                     |
| `duplication` | Bloco de 10+ linhas (70 tokens) repetido em `src` e `tools/*/src` (specs e mocks de fora)                                      | jscpd                    |
| `tests`       | Definições, regras das specs (`VERBO-T…`), execução e baseline de casos                                                        | Vitest (`tools/quality`) |
| `diff`        | A política de diff (abaixo)                                                                                                    | `tools/quality`          |

Comandos:

```bash
pnpm check                       # todos os gates; specs só do que mudou
pnpm check --full                # todas as specs, de todos os pacotes
pnpm check --base main           # specs do que mudou na branch desde main (e o diff contra ela)
pnpm check lint types            # só esses
pnpm test                        # roda as specs e grava a baseline
pnpm test sync                   # cria/atualiza as definições de teste
pnpm format                      # formata tudo
```

## Arquitetura cobrada

```
src/
  shared/kernel/              Result, AppError, defineContract, bridgeOf, dispatch, Handler (universal: sem Node, Electron ou DOM)
  shared/schemas/<n>.schema.ts       os schemas zod do domínio (arquivos do usuário e o que atravessa o IPC)
  shared/contracts/<m>.contract.ts   o contrato IPC de um módulo: operações com schemas zod de entrada e saída
  shared/bridge/verbo.bridge.ts      os contratos expostos em window.verbo, e o tipo da ponte
  server/index.ts             a montagem do servidor (Node puro, sem Electron): só liga as fábricas dos módulos
  server/assembly/<m>.ts      a fábrica de um módulo: recebe as dependências tipadas e devolve { handlers, jobs, exports }
  main/index.ts               a montagem do processo principal (a janela, a lista de servidores e o repasse ao servidor)
  <p>/shared/config/env.ts    o único arquivo de cada processo de Node que lê process.env (validado com zod)
  <p>/shared/providers/<n>/<n>.provider.ts          a interface (classe abstrata) de uma integração
  <p>/shared/providers/<n>/adapters/<lib>.adapter.ts  a implementação: o único lugar com pacotes e Node
  <p>/shared/providers/<n>/mocks/<variante>.mock.ts   dublês para as specs
  <p>/modules/<m>/handlers/<op>.handler.ts   atende uma operação do contrato chamando um service
  <p>/modules/<m>/services/<caso>.service.ts um caso de uso, falando com o mundo só por providers e repositórios
  <p>/modules/<m>/repositories/<n>.repository.ts  os arquivos do módulo nas pastas do usuário, já validados
  server/modules/<m>/public.port.ts         a porta do módulo: só tipos, o que os outros módulos enxergam dele
                              (<p> é `main` ou `server`: os dois seguem as mesmas regras)
  preload/index.ts            expõe window.verbo (bridgeOf dos contratos)
  renderer/src/main.tsx       monta o React
  renderer/src/modules/<m>/{views,components,hooks}   telas, componentes e o único lugar que chama window.verbo
  renderer/src/design-system/tokens.css               o único CSS: tokens do Tailwind (@theme, paleta padrão desligada) e estilos de base
  renderer/src/design-system/primitives/<n>.primitive.tsx  os únicos componentes com HTML e classes do Tailwind, um elemento cada
  renderer/src/design-system/patterns/<n>.pattern.tsx      arranjos de primitives usados em várias telas, sem HTML nem classes
```

As pastas (com o papel e uma frase) são declaradas em `.quality/quality.json`, junto com os pacotes que cada processo pode importar.

### Regras de estrutura (`VERBO-S…`)

| Código | Regra                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S001   | Todo arquivo de `src` está numa pasta declarada (ou é uma entrada declarada). Pasta de assets não tem código, as outras só têm código. Declaração sem arquivo reprova                                                                                                                                                                                                                                                                                    |
| S002   | Pastas e arquivos em kebab-case, com o sufixo do papel (`.handler.ts`, `.adapter.ts`, `.view.tsx`…). O provider se chama como a pasta, o hook começa com `use-`, e o nome não repete o módulo/provider (`system/services/versions.service.ts`, não `system-versions`)                                                                                                                                                                                    |
| S003   | Fronteira entre processos: o renderer não importa main/server/preload, `electron` nem Node; main e server não se importam (nem o renderer); o server não importa `electron`; o preload só importa `electron` e `shared`; o `shared` não usa Node, Electron nem DOM                                                                                                                                                                                       |
| S004   | IPC só por contrato: cada contrato exporta só `const <m>Contract = defineContract('<m>', …)`, cada operação tem exatamente um handler (`readonly contract = <m>Contract.<op>`), todo contrato está na ponte, e nome de canal nunca é escrito à mão                                                                                                                                                                                                       |
| S005   | Integração por interface: pacotes, módulos e globais do Node só nos adapters (e nas entradas). Cada provider é uma classe abstrata com métodos abstratos que retornam `Result`, com ao menos um adapter que a estende (um por biblioteca); mocks também a estendem                                                                                                                                                                                       |
| S006   | Quem importa quem: handler → service; service → repository/provider/service; repository → provider; adapter e mock → o próprio provider; ninguém importa adapter, mock ou entrada                                                                                                                                                                                                                                                                        |
| S007   | Injeção pelo construtor: `new` de adapter/repository/service/handler/mock só na montagem; service recebe providers, repositories e services, repository só providers, handler só services                                                                                                                                                                                                                                                                |
| S008   | Um export por arquivo, com o nome do arquivo (`VersionsService`, `WelcomeView`, `useVersions`); service tem só `execute()` público, handler só `handle()`                                                                                                                                                                                                                                                                                                |
| S009   | Sem estado que sobrevive à chamada: `let`/`var` no nível do módulo e campo `static` mutável                                                                                                                                                                                                                                                                                                                                                              |
| S010   | `process.env` só em `src/main/shared/config/env.ts` (e `tools/quality/src/shared/config/env.ts`)                                                                                                                                                                                                                                                                                                                                                         |
| S011   | No `shared` e no main (fora dos adapters), nada de `Date`, `Math.random`, `performance.now`, `crypto.randomUUID` nem timers: injete um provider                                                                                                                                                                                                                                                                                                          |
| S012   | Sem ciclo de import entre arquivos nem entre pastas, e sem cadeia de `else if`                                                                                                                                                                                                                                                                                                                                                                           |
| S013   | No renderer, `window.verbo` só dentro de `hooks/`; `window.electron`/`window.api` não existem                                                                                                                                                                                                                                                                                                                                                            |
| S014   | HTML (`<div>`, `<img>`…), `className`, `style` e import de CSS só nas primitives; views, components, patterns e hooks compõem primitives e patterns. Numa primitive, estilo é só `className` (nada de `style`)                                                                                                                                                                                                                                           |
| S015   | Nenhum CSS além de `design-system/tokens.css` (importado pela entrada do renderer)                                                                                                                                                                                                                                                                                                                                                                       |
| S016   | Nenhum valor arbitrário do Tailwind (`bg-[#123]`, `w-[13px]`, `bg-(--x)`): cor, espaço e tamanho vêm dos tokens                                                                                                                                                                                                                                                                                                                                          |
| S017   | Toda classe de uma primitive existe: a régua confere cada uma com o compilador do próprio Tailwind e os tokens do app (uma classe inventada, com erro ou da paleta padrão reprova). As classes ficam em texto (ou em mapas `const` de variantes), nunca montadas por uma chamada                                                                                                                                                                         |
| S018   | Render puro: views, components, patterns e primitives não leem relógio, aleatoriedade, timers, storage, rede nem globais do navegador no corpo; isso fica para efeitos (`useEffect`) e handlers de evento (`on*`)                                                                                                                                                                                                                                        |
| S019   | Biblioteca de UI (listada em `packages.primitives` no manifesto) só dentro de uma primitive                                                                                                                                                                                                                                                                                                                                                              |
| S020   | A paleta é a única fonte de cor: cada `--color-*` de tokens.css é um `#rrggbb`, e cada tema (`[data-theme='…']`) define exatamente os tokens do `@theme`; nenhum outro arquivo escreve cor (hex fora da paleta, rgb(), oklch()…), e nenhuma classe cria cor (degradê, /opacidade, sombra com cor)                                                                                                                                                        |
| S021   | Fornecedor só no adapter: os nomes de `app.vendors` no manifesto (`claude-code`, `codex`, `github`, `docker`) só aparecem, como texto ou como chave, nos adapters, nos mocks, na montagem e nas primitives (a marca). Nenhum provider ou módulo leva o nome de um fornecedor: o contrato é a capacidade, e o fornecedor é um adapter dela                                                                                                                |
| S022   | Sistema só na montagem: `process.platform`, `process.arch`, as funções de sistema do `node:os` e os nomes de sistema (`'win32'`, `'darwin'`, `'linux'`…) só nas entradas, que escolhem o adapter. `/proc` e `/sys` só num adapter do Linux (`linux-<nome>.adapter.ts`), e o provider que tem um adapter de sistema tem os três (`linux-`, `macos-`, `windows-`)                                                                                          |
| S023   | Fora da montagem e do renderer, nada de escolher um shell (`'sh'`, `'bash'`, `'cmd.exe'`, `'powershell.exe'`…) nem de gerar script de shell (`#!…`): o comando passa pelo provider de processos, com o programa e os argumentos                                                                                                                                                                                                                          |
| S024   | Só grava arquivo quem está em `app.writers` no manifesto (o adapter de documentos, o de segredos e os adapters que gravam fora de uma raiz, cada um com o motivo): fora deles, nada de `writeFileSync`, `writeFile`, `appendFileSync`, `appendFile`, `createWriteStream`, `copyFileSync` nem `cp`. Neles, o arquivo inteiro só vai num temporário novo (`flag: 'wx'`), renomeado por cima depois: quem lê nunca vê a metade                              |
| S025   | Todo schema de arquivo salvo com versão (`version: z.literal(n)`) tem o `storedFile(schema, n, migrações)` dele no mesmo arquivo, com a mesma versão e as migrações das versões de antes sem degrau faltando. Fora dos schemas, o arquivo se lê pelo registro (`xStored.safeParse`/`load`, que migra e ignora o campo de uma versão mais nova), nunca pelo `safeParse` do schema estrito                                                                 |
| S026   | Nada de processo síncrono (`execFileSync`, `execSync`, `spawnSync`) fora da montagem: o servidor atende tudo num event loop só. Processo é assíncrono, com prazo (`timeout`), atrás de um provider; a chamada síncrona curta da montagem também tem prazo                                                                                                                                                                                                |
| S027   | No servidor, falha é `Result`: nos adapters, services, handlers e repositories, nada de `throw` nem de `.parse(…)` que lança fora de um `try` com `catch` (na mesma função). Promessa disparada com `void` só com `.catch`, `.then(ok, falhou)` ou os helpers `background`/`cycle` do kernel                                                                                                                                                             |
| S028   | Hook do renderer não relê por relógio (`setInterval`, `setTimeout`): o estado do app chega pelos eventos do servidor, no store dos recursos (`renderer/src/shared/hooks`). Só os hooks listados em `app.timers` no manifesto (a amostragem do que vem de fora do app, como o uso da máquina) têm relógio                                                                                                                                                 |
| S029   | Evento só pelo contrato: todo evento que o servidor (ou o processo principal) empurra tem schema em `<x>Events = defineEvents('<x>', …)` no contrato do módulo (e só ali), está no catálogo da ponte, e o canal dele nunca é escrito à mão; o renderer assina os eventos só pela ponte (`window.verbo.on`), nunca pelo IPC                                                                                                                               |
| S030   | Fronteira entre os módulos do servidor: os módulos e as arestas entre eles estão no grafo `app.modules` do manifesto, sem ciclo. Um módulo só importa outro pela porta dele (`src/server/modules/<módulo>/public.port.ts`, só tipos: recortes dos repositories e services do módulo) e por uma aresta declarada; uma aresta que nenhum import usa sai do grafo                                                                                           |
| S031   | Repository com estado na memória (algum campo na classe: um `Map`, uma fila, um contador) nasce uma vez só na montagem do servidor: na fábrica do próprio módulo (`src/server/assembly/<módulo>.ts`), numa função com nome chamada uma vez; os outros módulos recebem a mesma instância pelas exportações da fábrica                                                                                                                                     |
| S032   | Agregado vem do servidor: views, components e hooks do renderer não dobram (`.reduce`), agrupam (`Map.groupBy`, `Object.groupBy`) nem contam (`.filter(…).length`). A mediana, a contagem por estado e a soma vêm prontas de uma operação do contrato, e um cliente remoto não reimplementa nada; primitives e patterns desenham, e o estado da interface (o layout) mora num reducer (`<módulo>/reducers/<nome>.reducer.ts`, testado à parte)           |
| S033   | Texto da interface só dos catálogos: views e components não escrevem texto visível (texto no JSX, `{'…'}` ou as props `label`, `title`, `placeholder`, `aria-label`, `alt`, `hint`, `description`, `tooltip`, `empty`). O texto vem do catálogo do idioma (`<módulo>/catalogs/<idioma>.catalog.ts`, só dados com chaves), pelo hook de texto do módulo; os rótulos de estado comuns e os formatadores (número, duração, data) moram no módulo `language` |

`tools/quality` segue S001, S002, S009, S010 e S012 (com as pastas declaradas em `tools.quality.folders`), além de todos os outros gates.

## Testes

- **Alvo:** todo arquivo de runtime dos papéis com lógica (kernel, ipc, config, adapter, repository, handler, service, view, component, hook, primitive, pattern) e todo arquivo de `tools/quality/src` fora de `entries/`. Arquivos só de tipos, schemas, contratos, a ponte, providers (abstratos) e mocks ficam de fora.
- **Definições:** `.quality/tests/definitions.json` (e `tools/quality/.quality/tests/definitions.json`), com um código por alvo (2 a 6 letras ou dígitos) e as categorias ligadas. `pnpm test sync` cria e atualiza.
- **Categorias:** `business` é obrigatória; handlers também exigem `validation` (entrada recusada pelo contrato) e `contract` (a saída é a do contrato). `browser` (casos `[<CÓDIGO>-BRW-…]`) é opcional, ligada por alvo nas definições, como `validation` e `contract` fora dos handlers.
- **Navegador:** a spec `browser` de um alvo do renderer (`<alvo>.browser.unit.spec.tsx`, ao lado dele) roda no projeto `browser` do `vitest.config.mts`: um Chromium headless (o Playwright), com viewport fixo de 1280×800 e o `tokens.css` carregado pelo projeto (a spec não importa CSS), com os tokens, o Tailwind e as fontes de verdade. É onde se mede o que o happy-dom não calcula: as caixas do layout (`getBoundingClientRect`), as animações (`getAnimations`). As caixas se comparam entre fases da mesma execução, depois de `document.fonts.ready` e de um quadro (`requestAnimationFrame`), nunca com números escritos na spec (eles dependem da fonte). O projeto `dom` não roda essas specs, e o `browser` só roda elas; o `pnpm check` e o `pnpm test` rodam os dois. O Chromium se instala uma vez (veja [desenvolvimento.md](desenvolvimento.md#comandos)).
- **Nível:** `unit` por padrão. Um alvo cujo trabalho é só conduzir um programa externo (rodar o tsc, o Knip, o Vitest) é `e2e`: as specs dele (`.e2e.spec.ts`, casos `[CODIGO-BUS-E01]`) rodam o programa de verdade. O nível só muda o nome da spec e o ID dos casos.
- **Arquivo:** ao lado do alvo, `<alvo>.<categoria>.<nível>.spec.ts(x)`, importando o alvo por caminho relativo e `describe`/`test`/`expect` de `vitest`.
- **Casos:** títulos começando com `[<CÓDIGO>-<BUS|VAL|CTR>-<U|E><NN>]`, cada um com pelo menos um `expect`.
- **Baseline:** `.quality/tests/baseline.json` guarda cada caso e o número de asserções dele. Perder um caso ou uma asserção só com `pnpm test --accept-losses` e aprovação humana.
- **Sem teste de mutação:** a régua não mede cobertura por mutação. O Stryker foi removido por decisão do usuário: era lento demais para rodar a cada alteração. O que sustenta a cobertura são as outras regras: todo alvo tem spec em cada categoria ligada, todo caso tem ID e afirma algo com asserção exata (sem lógica, sem mock de módulo, sem cast), e a baseline não deixa sumir caso nem asserção sem aprovação. Isso garante que o teste existe e é rígido, não que ele pega toda mudança de comportamento: essa parte fica com quem escreve e revisa a spec.

### Regras das specs (`VERBO-T…`)

| Código | Regra                                                                                                                                                          |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T001   | As definições batem com os alvos: um por alvo, código válido e único, categorias obrigatórias ligadas                                                          |
| T002   | Toda categoria ligada tem a sua spec                                                                                                                           |
| T003   | Toda spec é de um alvo, de uma categoria ligada e do nível da definição                                                                                        |
| T004   | Sem lógica na spec: `if`, laços, `switch`, ternário, `try`                                                                                                     |
| T005   | Sem `.skip`, `.only`, `.todo`, `.skipIf`, `.runIf`                                                                                                             |
| T006   | Sem asserção fraca, parcial, constante ou snapshot (`toBeTruthy`, `toEqual`, `toMatchObject`, `toContain`, `toMatch`, `expect.any`, `toThrow()` sem mensagem…) |
| T007   | Sem mocks de módulo (`vi.mock`, `vi.spyOn`, `vi.stubGlobal`…): dublês vêm de `providers/<n>/mocks` ou são passados por parâmetro                               |
| T008   | Sem tempo real nem aleatoriedade (`Date.now`, `new Date()`, `setTimeout`, `Math.random`)                                                                       |
| T009   | Sem cast (`as`, `<T>`, `!`), exceto `as const`                                                                                                                 |
| T010   | A spec importa o arquivo que testa                                                                                                                             |
| T011   | A spec importa de `vitest`                                                                                                                                     |
| T012   | Todo caso começa com o ID do alvo/categoria/nível, sem repetir                                                                                                 |
| T013   | Todo caso afirma algo, e toda spec tem casos                                                                                                                   |
| T014   | Todo caso passa                                                                                                                                                |
| T015   | Nenhuma perda (caso ou asserção) sem aprovação                                                                                                                 |
| T016   | A baseline bate com as specs (rode `pnpm test`)                                                                                                                |
| T017   | Removida (era: alvo novo com mutação ≥ 80; o teste de mutação saiu da régua)                                                                                   |
| T018   | Removida (era: score de mutação registrado não cai)                                                                                                            |

## Política de diff

Achados **FIX** bloqueiam. Achados **HUMAN** passam com `VERBO_APPROVED=1` no commit.

| Achado                                                                                                                                                                                                                 | Nível |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Linha nova com supressão de lint, do TypeScript, do Prettier ou do jscpd, `as any` ou `as unknown as`                                                                                                                  | FIX   |
| Dependência sem versão exata (fora `workspace:*`)                                                                                                                                                                      | FIX   |
| Mudança em `.oxlintrc.json`, `.prettierrc.json`, `.prettierignore`, `tsconfig.base.json`, `vitest.config.mts` (do app e da ferramenta), `.quality/quality.json`, `.quality/hooks/*`, `tools/quality/src` ou `.github/` | HUMAN |
| Dependência nova                                                                                                                                                                                                       | HUMAN |
| Alvo removido ou categoria desligada nas definições, perda na baseline                                                                                                                                                 | HUMAN |

## Hooks

`pnpm install` roda o `prepare`, que compila `tools/quality` e aponta `core.hooksPath` para `.quality/hooks`: o `commit-msg` exige Conventional Commits em inglês (`tipo(escopo)?: descrição`, até 100 caracteres, só ASCII: um acento ou um `ç` denunciam a mensagem em português e a recusam). Um `core.hooksPath` de outra ferramenta é respeitado, com aviso.
