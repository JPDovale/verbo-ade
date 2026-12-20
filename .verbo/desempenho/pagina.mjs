// O lado da página dos cenários da medição de desempenho (docs/desempenho.md): o cenarios.mjs injeta
// o `script()` na página depois de cada carga, e ele põe em window.__cenario as leituras de cada
// cenário, feitas sobre o instrumento do modo web (window.__verboPerf, do src/renderer/src/web.ts).
// As funções abaixo rodam no navegador, não no Node: o script é o texto delas.

/** A propriedade global do instrumento e a dos cenários. */
const PROBE = '__verboPerf';
const SCENARIOS = '__cenario';

/**
 * Os nomes de componentes do cenário 8, guardados enquanto a página não recarrega: os da tela de
 * partida e os das janelas. O script injetado tem o seu (o mesmo texto), novo a cada carga.
 */
const NOVOS_NOMES = '{ partida: new Set(), janela: new Set() }';
const NOMES = { partida: new Set(), janela: new Set() };

/**
 * O clique do cenário 9 em andamento: o instante do `pointerdown` e a espera pelo efeito dele. O
 * script injetado tem o seu, novo a cada carga.
 */
const NOVO_CLIQUE = '{ inicio: null, visto: null }';
const CLIQUE = { inicio: null, visto: null };

function espera(ms) {
  return new Promise((done) => {
    setTimeout(done, ms);
  });
}

function soma(values) {
  return values.reduce((total, value) => total + value, 0);
}

function arredonda(value) {
  return value === null ? null : Math.round(value);
}

function leitor() {
  return window[PROBE];
}

/**
 * O relógio do próprio app: a barra de status e as máquinas dela (`MachinesComponent`) releem o uso
 * da máquina a cada 2 s (um hook de app.timers). Um commit que só rendeu a partir delas não conta no
 * "assentar".
 */
function fundo(commit) {
  const relogio = ['StatusBarComponent', 'MachinesComponent'];
  return commit.roots.length > 0 && commit.roots.every((root) => relogio.includes(root));
}

/** Espera `quieto` ms sem commits do app (fora o fundo), contados a partir de `desde`. */
async function assentar(desde, quieto = 2000, limite = 30000) {
  for (;;) {
    const lido = leitor().read();
    const app = lido.commits.filter((commit) => !fundo(commit));
    const fim = Math.max(app.at(-1)?.at ?? 0, desde);
    if (lido.now - fim >= quieto || lido.now - desde >= limite) return { ...lido, app };
    await espera(100);
  }
}

/** Os componentes que mais renderam (montagens + atualizações), do maior para o menor. */
function maiores(renders, quantos = 12) {
  return Object.entries(renders)
    .map(([nome, vezes]) => [nome, vezes.mounts + vezes.updates])
    .toSorted((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, quantos);
}

function longas(lido) {
  return {
    longTasks: lido.longTasks.length,
    longTasksMs: arredonda(soma(lido.longTasks.map((task) => task.duration))),
  };
}

function resumo(lido, desde) {
  const ultimo = lido.app.at(-1);
  return {
    ms: ultimo ? arredonda(ultimo.frame - desde) : 0,
    commits: lido.app.length,
    componentes: soma(lido.app.map((commit) => commit.components)),
    ...longas(lido),
    chamadas: soma(Object.values(lido.calls)),
    porOperacao: lido.calls,
    renders: maiores(lido.renders),
  };
}

function botao(texto) {
  return [...document.querySelectorAll('button')].find((button) =>
    button.textContent.trim().startsWith(texto),
  );
}

function fechar(titulo) {
  return [...document.querySelectorAll('button[aria-label="Close"]')].find((button) =>
    button.parentElement.textContent.trim().startsWith(titulo),
  );
}

/**
 * Espera assentar, zera, clica no elemento que `achar` devolve (achado depois de assentar) e espera
 * assentar de novo: as leituras e o instante do clique.
 */
async function clicado(achar, descricao) {
  await assentar(performance.now());
  const elemento = achar();
  if (!elemento) throw new Error(`cenário: não achei ${descricao}`);
  leitor().reset();
  const desde = performance.now();
  elemento.click();
  return { lido: await assentar(desde), desde };
}

/** Clica e mede até o quadro seguinte ao último commit, depois de 2 s sem commits. */
async function medirClique(texto) {
  const { lido, desde } = await clicado(() => botao(texto), `o botão "${texto}"`);
  return resumo(lido, desde);
}

async function carga() {
  const lido = await assentar(0);
  const ultimo = lido.app.at(-1);
  return {
    visivel: performance
      .getEntriesByType('visibility-state')
      .every((entry) => entry.name === 'visible'),
    fcp: arredonda(lido.paint.fcp),
    lcp: arredonda(lido.paint.lcp),
    assentou: ultimo ? arredonda(ultimo.at) : null,
    commits: lido.app.length,
    componentes: soma(lido.app.map((commit) => commit.components)),
    ...longas(lido),
    chamadas: soma(Object.values(lido.calls)),
    porOperacao: lido.calls,
  };
}

/** Abre o chat `titulo` (a janela nova ao lado) e a fecha depois de medir. */
async function trocaChat(titulo) {
  const medida = await medirClique(titulo);
  fechar(titulo).click();
  return medida;
}

/** Vai ao contexto `alvo` e volta ao `volta` depois de medir. */
async function trocaContexto(alvo, volta) {
  const medida = await medirClique(alvo);
  botao(volta).click();
  return medida;
}

/**
 * As teclas desde o último `reset()`: a duração de cada `keydown` pelo Event Timing. As que não
 * geraram registro (abaixo de 16 ms) ficam abaixo de todas as registradas.
 */
function teclas(total) {
  const lido = leitor().read();
  const duracoes = lido.inputs
    .filter((entry) => entry.name === 'keydown')
    .map((entry) => entry.duration)
    .toSorted((a, b) => a - b);
  const faltam = total - duracoes.length;
  const posicao = (quantil) => Math.ceil(quantil * total) - 1;
  const em = (quantil) =>
    posicao(quantil) < faltam ? '< 16 ms' : duracoes[posicao(quantil) - faltam];
  return {
    registradas: duracoes.length,
    mediana: em(0.5),
    p95: em(0.95),
    acima16: duracoes.filter((duracao) => duracao > 16).length,
    acima50: duracoes.filter((duracao) => duracao > 50).length,
    commits: lido.commits.length,
    componentes: soma(lido.commits.map((commit) => commit.components)),
    longTasks: lido.longTasks.length,
    renders: maiores(lido.renders),
  };
}

/** O elemento rolável com o maior conteúdo: a conversa do chat longo, quando ele está aberto. */
function rolavel() {
  return [...document.querySelectorAll('*')]
    .filter((element) => /auto|scroll/.test(getComputedStyle(element).overflowY))
    .filter((element) => element.scrollHeight > element.clientHeight + 100)
    .toSorted((a, b) => b.scrollHeight - a.scrollHeight)[0];
}

/** Se uma lista ainda tem itens escondidos acima (o marcador da TailList está na página). */
function revelando() {
  return document.querySelector('div[aria-hidden="true"].h-px') !== null;
}

function quadro() {
  return new Promise((done) => {
    requestAnimationFrame(done);
  });
}

/**
 * Rola até o topo, um passo de 800 px por quadro, e segue subindo enquanto o conteúdo acima crescer
 * ou uma lista ainda tiver itens escondidos (a TailList revela os de cima e mantém o lugar), até 120
 * quadros parados no topo; depois espera assentar. O tempo vai até o último quadro em que algo mudou.
 * Cada passo vem depois de um gesto (a roda para cima), como a pessoa rolando: sem ele, o chat (que
 * só solta o fim com um gesto) voltaria ao fim quando o conteúdo crescesse.
 */
async function rolarAoTopo() {
  const elemento = rolavel();
  leitor().reset();
  const desde = performance.now();
  const estado = { altura: -1, parado: 0, fim: desde };
  for (let quadros = 0; quadros < 5000 && estado.parado < 120; quadros += 1) {
    elemento.dispatchEvent(new WheelEvent('wheel', { deltaY: -800, bubbles: true }));
    elemento.scrollTop = Math.max(0, elemento.scrollTop - 800);
    const quieto =
      elemento.scrollTop === 0 && elemento.scrollHeight === estado.altura && !revelando();
    estado.parado = quieto ? estado.parado + 1 : 0;
    estado.fim = quieto ? estado.fim : performance.now();
    estado.altura = elemento.scrollHeight;
    await quadro();
  }
  const lido = await assentar(performance.now());
  return { ms: arredonda(estado.fim - desde), ...longas(lido), commits: lido.commits.length };
}

function dom() {
  return {
    nos: document.getElementsByTagName('*').length,
    heapMB: Math.round(performance.memory.usedJSHeapSize / 10_000) / 100,
  };
}

function ocioso() {
  const lido = leitor().read();
  return {
    commits: lido.commits.length,
    componentes: soma(lido.commits.map((commit) => commit.components)),
    raizes: [...new Set(lido.commits.flatMap((commit) => commit.roots))].toSorted(),
    chamadas: lido.calls,
    eventos: lido.events,
    renders: maiores(lido.renders, 20),
  };
}

/** Os componentes que montaram nas leituras (uma ou mais vezes), pelo nome. */
function montados(lido) {
  return Object.entries(lido.renders)
    .filter(([, vezes]) => vezes.mounts > 0)
    .map(([nome]) => nome);
}

/**
 * Cenário 8: guarda os componentes montados desde o último `reset()` (ou desde a carga) como os da
 * tela de partida (a barra lateral, as boas-vindas). Os que montam ao abrir uma janela e não estão
 * aqui são os das janelas.
 */
function partida() {
  montados(leitor().read()).forEach((nome) => NOMES.partida.add(nome));
  return NOMES.partida.size;
}

/**
 * Uma medida do cenário 8: a da troca (sem a lista dos que renderam), os eventos e as atualizações
 * de quem já estava montado antes do clique: no total, só dos componentes das janelas (as
 * renderizações extras nas janelas que já estavam abertas) e os que mais atualizaram.
 */
function medidaJanela(lido, desde) {
  montados(lido)
    .filter((nome) => !NOMES.partida.has(nome))
    .forEach((nome) => NOMES.janela.add(nome));
  const antes = Object.entries(lido.renders)
    .filter(([, vezes]) => vezes.beforeReset > 0)
    .map(([nome, vezes]) => [nome, vezes.beforeReset]);
  const medida = Object.entries(resumo(lido, desde)).filter(([chave]) => chave !== 'renders');
  return {
    ...Object.fromEntries(medida),
    eventos: soma(Object.values(lido.events)),
    porEvento: lido.events,
    atualizacoes: soma(antes.map(([, vezes]) => vezes)),
    extras: soma(antes.filter(([nome]) => NOMES.janela.has(nome)).map(([, vezes]) => vezes)),
    atualizados: antes.toSorted((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 5),
  };
}

/** Abre a janela do chat `titulo` pelo item da barra lateral (a ação `open` das janelas). */
async function abrirJanela(titulo) {
  const { lido, desde } = await clicado(() => botao(titulo), `o chat "${titulo}" na barra lateral`);
  return medidaJanela(lido, desde);
}

/** Fecha a aba (ou a janela) do chat `titulo` pelo botão de fechar dela (a ação `close`). */
async function fecharJanela(titulo) {
  const { lido, desde } = await clicado(() => fechar(titulo), `o botão de fechar de "${titulo}"`);
  return medidaJanela(lido, desde);
}

/** Por que um shell não abre no sandbox: o erro do `terminals:open` (um que abriu sai na hora). */
async function falhaDoShell(sandbox) {
  const aberto = await window.verbo.terminals.open({ sandbox, cols: 80, rows: 24 });
  if (!aberto.ok) return { code: aberto.error.code, message: aberto.error.message };
  await window.verbo.terminals.close({ id: aberto.value.id });
  return { code: null, message: 'o terminals:open respondeu, mas nenhum .xterm montou' };
}

/**
 * Abre o terminal do sandbox no dock da janela à mostra. Numa janela estreita (uma das três
 * colunas), o dock começa recolhido: antes, o botão de mostrá-lo (`dock`, medido à parte). O botão do
 * terminal mostra a seção, que abre um shell sozinha quando não há nenhum (o sandbox está parado);
 * sem shell depois disso, o botão do terminal novo (`novo`). Sem `.xterm` no fim, `falha` diz o erro
 * do `terminals:open`.
 */
async function abrirShell(sandbox) {
  const recolhido = document.querySelector('button[aria-label="Terminal"]') === null;
  const dock = recolhido
    ? await clicado(
        () => document.querySelector('button[aria-label="Show environment"]'),
        'o botão de mostrar o dock',
      ).then(({ lido: depois, desde: clique }) => medidaJanela(depois, clique))
    : null;
  const { lido, desde } = await clicado(
    () => document.querySelector('button[aria-label="Terminal"]'),
    'o botão do terminal no dock',
  );
  const medida = medidaJanela(lido, desde);
  const sozinho = document.querySelector('.xterm') !== null;
  const novo = sozinho
    ? null
    : await clicado(
        () => document.querySelector('button[aria-label="New terminal"]'),
        'o botão de terminal novo',
      ).then(({ lido: depois, desde: clique }) => medidaJanela(depois, clique));
  const xterm = document.querySelectorAll('.xterm').length;
  const falha = xterm === 0 ? { falha: await falhaDoShell(sandbox) } : {};
  return { ...medida, dock, novo, xterm, ...falha };
}

/** Fecha o shell aberto pela aba dele (`closeShell`, que chama o `terminals:close`). */
async function fecharShell() {
  const { lido, desde } = await clicado(
    () => document.querySelector('button[aria-label^="Close terminal"]'),
    'o botão de fechar o shell',
  );
  return medidaJanela(lido, desde);
}

/** Quantas janelas dos `titulos` continuam abertas (0: voltaram as boas-vindas). */
function abertas(titulos) {
  return titulos.filter((titulo) => fechar(titulo) !== undefined).length;
}

/** Todos os nós do documento (elementos, textos, comentários e o próprio documento). */
function nosNoDocumento() {
  const andar = document.createTreeWalker(document, NodeFilter.SHOW_ALL);
  let nos = 1;
  while (andar.nextNode()) nos += 1;
  return nos;
}

/**
 * O que está vivo agora, no fim de um ciclo do cenário 8 (depois da coleta de lixo): os nós no
 * documento, as assinaturas da ponte, os timers, os observers, os `.xterm` e as sessões do servidor
 * no sandbox (pelo `terminals:list`).
 */
async function vivos(sandbox) {
  const lido = leitor().read();
  const sessoes = await window.verbo.terminals.list({ sandbox });
  return {
    nosDocumento: nosNoDocumento(),
    assinaturas: soma(Object.values(lido.liveSubscriptions)),
    assinaturasPorCanal: lido.liveSubscriptions,
    timers: lido.pendingTimers,
    observers: lido.liveObservers,
    xterm: document.querySelectorAll('.xterm').length,
    sessoes: sessoes.ok ? sessoes.value.terminals.length : null,
    ...(sessoes.ok ? {} : { sessoesErro: sessoes.error.message }),
  };
}

/**
 * Espera, quadro a quadro, até `pronto()` valer: o instante do quadro em que valeu (passado o limite,
 * nada).
 */
async function quandoValer(pronto, limite = 10000) {
  const inicio = performance.now();
  while (!pronto()) {
    if (performance.now() - inicio > limite) return null;
    await quadro();
  }
  return performance.now();
}

/** O menu aberto na página, se há um. */
function menuAberto() {
  return document.querySelector('[role="menu"]');
}

/**
 * Uma medida do cenário 9: o resumo (até o quadro seguinte ao último commit), quando a tela mostrou o
 * efeito (o menu, o chat fora da barra) e as raízes de cada commit (de onde partiu cada atualização).
 */
function medidaMenu(lido, desde, viu) {
  return {
    ...resumo(lido, desde),
    viuMs: viu === null ? null : arredonda(viu - desde),
    raizes: lido.app.map((commit) => commit.roots),
  };
}

/** A opção `rotulo` do menu aberto. */
function opcaoDoMenu(rotulo) {
  const opcoes = [...(menuAberto()?.querySelectorAll('button') ?? [])];
  return opcoes.find((opcao) => opcao.textContent.trim() === rotulo);
}

/**
 * Prepara um clique do cenário 9, que o cenarios.mjs faz pelo DevTools, como um mouse (o ponteiro
 * chega, aperta e solta): assenta, zera as leituras e, no próximo `pointerdown` (o começo do clique),
 * guarda o instante dele e passa a esperar, quadro a quadro, o efeito (`pronto`). Devolve o centro do
 * elemento, onde clicar.
 */
async function mirar(achar, descricao, pronto) {
  await assentar(performance.now());
  const elemento = achar();
  if (!elemento) throw new Error(`cenário: não achei ${descricao}`);
  elemento.scrollIntoView({ block: 'nearest' });
  const caixa = elemento.getBoundingClientRect();
  CLIQUE.inicio = null;
  CLIQUE.visto = null;
  const comecou = (event) => {
    CLIQUE.inicio = event.timeStamp;
    CLIQUE.visto = quandoValer(pronto);
  };
  window.addEventListener('pointerdown', comecou, { capture: true, once: true });
  leitor().reset();
  return { x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
}

/** O chat `titulo` da barra, para o clique direito: o efeito é o menu à mostra. */
function mirarChat(titulo) {
  return mirar(
    () => botao(titulo),
    `o chat "${titulo}" na barra`,
    () => menuAberto() !== null,
  );
}

/** Arquivar, no menu aberto: o efeito é o chat `titulo` fora da barra. */
function mirarArquivar(titulo) {
  return mirar(
    () => opcaoDoMenu('Archive'),
    '"Archive" no menu',
    () => botao(titulo) === undefined,
  );
}

/** Depois do clique: a medida, desde o `pointerdown`, até o efeito na tela e até assentar. */
async function clicou() {
  const desde = CLIQUE.inicio;
  if (desde === null) throw new Error('cenário: o clique não chegou à página');
  const viu = await CLIQUE.visto;
  return medidaMenu(await assentar(desde), desde, viu);
}

/** Fora da medida: desarquiva o chat `titulo` pelo servidor e espera ele voltar à barra e assentar. */
async function desarquivar(titulo) {
  const listados = await window.verbo.chats.list({});
  const chat = listados.ok ? listados.value.chats.find((one) => one.title === titulo) : undefined;
  if (!chat) throw new Error(`cenário: não achei o chat "${titulo}" no servidor`);
  const feito = await window.verbo.chats.archive({ id: chat.id, archived: false });
  if (!feito.ok) throw new Error(`cenário: o desarquivar falhou: ${feito.error.message}`);
  if ((await quandoValer(() => botao(titulo) !== undefined)) === null)
    throw new Error(`cenário: o chat "${titulo}" não voltou à barra`);
  await assentar(performance.now());
}

/** O que a página expõe aos cenários (o cenarios.mjs chama cada um pelo nome). */
const EXPOSTAS = [
  assentar,
  carga,
  trocaChat,
  trocaContexto,
  medirClique,
  teclas,
  rolarAoTopo,
  dom,
  ocioso,
  partida,
  abrirJanela,
  fecharJanela,
  abrirShell,
  fecharShell,
  abertas,
  vivos,
  mirarChat,
  mirarArquivar,
  clicou,
  desarquivar,
];
const AUXILIARES = [
  espera,
  soma,
  arredonda,
  leitor,
  fundo,
  maiores,
  longas,
  resumo,
  botao,
  fechar,
  rolavel,
  revelando,
  quadro,
  clicado,
  montados,
  medidaJanela,
  falhaDoShell,
  nosNoDocumento,
  quandoValer,
  menuAberto,
  medidaMenu,
  opcaoDoMenu,
  mirar,
];

/** O script injetado na página: as funções acima e o objeto dos cenários, num escopo só dele. */
export function script() {
  const funcoes = [...AUXILIARES, ...EXPOSTAS].map(String).join('\n');
  const nomes = EXPOSTAS.map((funcao) => funcao.name).join(', ');
  return [
    '(() => {',
    `const PROBE = ${JSON.stringify(PROBE)};`,
    `const NOMES = ${NOVOS_NOMES};`,
    `const CLIQUE = ${NOVO_CLIQUE};`,
    funcoes,
    `window[${JSON.stringify(SCENARIOS)}] = {`,
    `  ${nomes},`,
    '  fechar: (titulo) => fechar(titulo).click(),',
    '  reset: () => leitor().reset(),',
    '};',
    '})()',
  ].join('\n');
}
