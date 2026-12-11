// O lado da página dos cenários da medição de desempenho (docs/desempenho.md): o cenarios.mjs injeta
// o `script()` na página depois de cada carga, e ele põe em window.__cenario as leituras de cada
// cenário, feitas sobre o instrumento do modo web (window.__verboPerf, do src/renderer/src/web.ts).
// As funções abaixo rodam no navegador, não no Node: o script é o texto delas.

/** A propriedade global do instrumento e a dos cenários. */
const PROBE = '__verboPerf';
const SCENARIOS = '__cenario';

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
 * O relógio do próprio app: a barra de status relê o uso da máquina a cada 2 s (um hook de
 * app.timers). Um commit que só rendeu a partir dela não conta no "assentar".
 */
function fundo(commit) {
  return commit.roots.length > 0 && commit.roots.every((root) => root === 'StatusBarComponent');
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

/** Clica e mede até o quadro seguinte ao último commit, depois de 2 s sem commits. */
async function medirClique(texto) {
  await assentar(performance.now());
  leitor().reset();
  const desde = performance.now();
  botao(texto).click();
  return resumo(await assentar(desde), desde);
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
];

/** O script injetado na página: as funções acima e o objeto dos cenários, num escopo só dele. */
export function script() {
  const funcoes = [...AUXILIARES, ...EXPOSTAS].map(String).join('\n');
  const nomes = EXPOSTAS.map((funcao) => funcao.name).join(', ');
  return [
    '(() => {',
    `const PROBE = ${JSON.stringify(PROBE)};`,
    funcoes,
    `window[${JSON.stringify(SCENARIOS)}] = {`,
    `  ${nomes},`,
    '  fechar: (titulo) => fechar(titulo).click(),',
    '  reset: () => leitor().reset(),',
    '};',
    '})()',
  ].join('\n');
}
