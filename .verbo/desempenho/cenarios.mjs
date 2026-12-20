// Os cenários da medição de desempenho (docs/desempenho.md), de ponta a ponta: abre um Chrome sem
// janela (headless, perfil novo e temporário, 1280×800), conduz a interface servida pelo producao.sh
// (ou pelo `pnpm dev:web`) pelo protocolo do DevTools e lê o instrumento do modo web em cada cenário:
// a carga (1 de aquecimento e 5 medidas), as trocas de chat e de contexto (10 cada), as 100 teclas no
// composer, o chat longo aberto, a ociosidade de 60 s, o abrir e fechar janelas em ciclos (numa área
// de 2560×1440) e o menu de um chat da barra lateral (abrir e arquivar). Precisa da carga sintética (carga.sh) no servidor do sandbox. Grava o JSON com cada
// repetição e imprime o resumo (as medianas).
//
// Uso: node .verbo/desempenho/cenarios.mjs <url da página> <arquivo .json de saída>
//      (CHROME=<binário> troca o Chrome; o padrão é google-chrome; CENARIOS=longo roda só os do
//      chat longo: a troca curto → longo e o chat longo aberto; CENARIOS=janelas roda só o abrir e
//      fechar janelas; CICLOS=<n> troca os 20 ciclos medidos dele, só para conferir o roteiro;
//      CENARIOS=menu roda só o menu da barra lateral)
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { script } from './pagina.mjs';

const [url, saida] = process.argv.slice(2);
if (!url || !saida) {
  process.stderr.write('uso: node cenarios.mjs <url da página> <saida.json>\n');
  process.exit(2);
}

/** Só os cenários do chat longo (CENARIOS=longo), para medir de novo só essas linhas. */
const SO_LONGO = process.env.CENARIOS === 'longo';
/** Só o abrir e fechar janelas (CENARIOS=janelas), o cenário 8. */
const SO_JANELAS = process.env.CENARIOS === 'janelas';
/** Só o menu de um chat da barra lateral (CENARIOS=menu), o cenário 9. */
const SO_MENU = process.env.CENARIOS === 'menu';
/** Os ciclos medidos do cenário 9 (abrir o menu, arquivar e, fora da medida, desarquivar). */
const CICLOS_MENU = 10;

/** As janelas de cada ciclo, na ordem: 5 chats curtos do Projeto 1 e o do terminal, por último. */
const JANELAS = [1, 2, 3, 4, 5].map((n) => `Chat do projeto 1 (0${n})`).concat('Chat com terminal');
/** O sandbox da carga, ligado ao "Chat com terminal". */
const SANDBOX = 'carga-terminal';
/** A área do cenário 8: três colunas de janelas cabem (cada uma precisa de 720 px). */
const AREA = { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false };
/** Os ciclos medidos do cenário 8 (depois de um de aquecimento). */
const CICLOS = Number(process.env.CICLOS ?? 20);
/** O limite do cenário 8 inteiro: passou dele, a coleta para com erro. */
const PRAZO_JANELAS = 45 * 60_000;

/** O texto fixo das 100 teclas: só letras minúsculas, uma tecla cada. */
const TEXTO = 'abcdefghijklmnopqrstuvwxy'.repeat(4);
/** O intervalo entre as teclas: um digitador rápido, 10 por segundo. */
const ENTRE_TECLAS = 100;
const CHAT_A = 'Chat pessoal 09';
const CHAT_B = 'Chat pessoal 08';
const CHAT_LONGO = 'Chat longo';
const CONTEXTO = 'Projeto 1';
const PESSOAL = 'Personal';

const espera = (ms) =>
  new Promise((done) => {
    setTimeout(done, ms);
  });

/** O tempo de CPU da página que o DevTools mede (em segundos, desde que ela abriu). */
const CPU = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration'];

/** O tempo de CPU da página até agora, pelo domínio Performance do DevTools. */
async function cpu(aba) {
  const { metrics } = await aba.enviar('Performance.getMetrics');
  return Object.fromEntries(
    metrics.filter((metric) => CPU.includes(metric.name)).map((m) => [m.name, m.value]),
  );
}

/** O tempo de CPU gasto entre duas leituras, em ms. */
const gasto = (inicio, fim) =>
  Object.fromEntries(CPU.map((nome) => [nome, Math.round((fim[nome] - inicio[nome]) * 1000)]));

/** Sobe o Chrome sem janela e devolve o endereço do DevTools dele. */
function abrirChrome(perfil) {
  const chrome = spawn(process.env.CHROME ?? 'google-chrome', [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${perfil}`,
    '--window-size=1280,800',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--enable-precise-memory-info',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    'about:blank',
  ]);
  const endereco = new Promise((done, fail) => {
    chrome.stderr.on('data', (dados) => {
      const achado = /DevTools listening on (ws:\/\/\S+)/.exec(String(dados));
      if (achado) done(new URL(achado[1]).host);
    });
    chrome.once('exit', (codigo) => fail(new Error(`o Chrome saiu (${codigo})`)));
  });
  return { chrome, endereco };
}

/** Uma conexão com uma aba pelo protocolo do DevTools: comandos e eventos. */
async function conectar(endereco) {
  const abas = await (await fetch(`http://${endereco}/json/list`)).json();
  const socket = new WebSocket(abas.find((aba) => aba.type === 'page').webSocketDebuggerUrl);
  const pendentes = new Map();
  const ouvintes = new Map();
  socket.addEventListener('message', (mensagem) => {
    const dados = JSON.parse(String(mensagem.data));
    const pendente = pendentes.get(dados.id);
    if (pendente) {
      pendentes.delete(dados.id);
      if (dados.error) pendente.fail(new Error(dados.error.message));
      else pendente.done(dados.result);
    }
    (ouvintes.get(dados.method) ?? []).splice(0).forEach((ouvinte) => ouvinte(dados.params));
  });
  await new Promise((done) => {
    socket.addEventListener('open', done);
  });
  const contador = { proximo: 1 };
  const enviar = (method, params = {}) =>
    new Promise((done, fail) => {
      const id = contador.proximo++;
      pendentes.set(id, { done, fail });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const proximo = (method) =>
    new Promise((done) => {
      ouvintes.set(method, [...(ouvintes.get(method) ?? []), done]);
    });
  return { enviar, proximo, fechar: () => socket.close() };
}

/** Roda uma expressão na página (com await) e devolve o valor, em JSON. */
async function avaliar(aba, expressao) {
  const { result, exceptionDetails } = await aba.enviar('Runtime.evaluate', {
    expression: expressao,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails)
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

/** Carrega a página do zero (sem o layout guardado) e injeta os cenários. */
async function carregar(aba) {
  // Na primeira vez, a aba ainda está em about:blank, que não tem localStorage.
  await avaliar(aba, "location.protocol === 'about:' || localStorage.clear()");
  const carregou = aba.proximo('Page.loadEventFired');
  await aba.enviar('Page.navigate', { url });
  await carregou;
  await avaliar(aba, script());
}

async function tecla(aba, letra) {
  const base = { key: letra, code: `Key${letra.toUpperCase()}`, text: letra };
  await aba.enviar('Input.dispatchKeyEvent', { type: 'keyDown', ...base });
  await aba.enviar('Input.dispatchKeyEvent', { type: 'keyUp', key: letra, code: base.code });
}

async function digitar(aba) {
  await avaliar(aba, "document.querySelector('textarea').focus(); __cenario.reset()");
  const inicio = await cpu(aba);
  for (const letra of TEXTO) {
    await tecla(aba, letra);
    await espera(ENTRE_TECLAS);
  }
  await espera(1000);
  const medida = {
    ...(await avaliar(aba, `__cenario.teclas(${TEXTO.length})`)),
    cpuMs: gasto(inicio, await cpu(aba)),
  };
  await aba.enviar('Input.dispatchKeyEvent', { type: 'keyDown', commands: ['selectAll'] });
  await aba.enviar('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace' });
  await aba.enviar('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace' });
  return medida;
}

async function repetir(vezes, medir) {
  const medidas = [];
  for (let vez = 0; vez < vezes; vez += 1) medidas.push(await medir(vez));
  return medidas;
}

async function cargas(aba) {
  await carregar(aba);
  const aquecimento = await avaliar(aba, '__cenario.carga()');
  const medidas = await repetir(5, async () => {
    await carregar(aba);
    return avaliar(aba, '__cenario.carga()');
  });
  return { aquecimento, medidas };
}

async function chatLongo(aba) {
  const abrir = await avaliar(aba, `__cenario.medirClique(${JSON.stringify(CHAT_LONGO)})`);
  await aba.enviar('HeapProfiler.collectGarbage');
  const dom = await avaliar(aba, '__cenario.dom()');
  const rolar = await avaliar(aba, '__cenario.rolarAoTopo()');
  await avaliar(aba, `__cenario.fechar(${JSON.stringify(CHAT_LONGO)})`);
  return { abrir, ...dom, rolar };
}

async function cenarios(aba) {
  const carga = await cargas(aba);
  await avaliar(aba, `__cenario.medirClique(${JSON.stringify(CHAT_A)})`);
  const trocar = (expressao) => repetir(10, () => avaliar(aba, expressao));
  const curtoCurto = await trocar(`__cenario.trocaChat(${JSON.stringify(CHAT_B)})`);
  const curtoLongo = await trocar(`__cenario.trocaChat(${JSON.stringify(CHAT_LONGO)})`);
  const contexto = await trocar(
    `__cenario.trocaContexto(${JSON.stringify(CONTEXTO)}, ${JSON.stringify(PESSOAL)})`,
  );
  await avaliar(aba, '__cenario.assentar(performance.now())');
  const teclas = await digitar(aba);
  const longo = await chatLongo(aba);
  await avaliar(aba, '__cenario.assentar(performance.now()).then(() => __cenario.reset())');
  const inicio = await cpu(aba);
  await espera(60_000);
  const ocioso = {
    ...(await avaliar(aba, '__cenario.ocioso()')),
    cpuMs: gasto(inicio, await cpu(aba)),
  };
  const janelas = await abrirEFechar(aba);
  const menu = await menuDaBarra(aba);
  return {
    carga,
    troca: { curtoCurto, curtoLongo, contexto },
    teclas,
    longo,
    ocioso,
    janelas,
    menu,
  };
}

/**
 * Só o chat longo (CENARIOS=longo): a carga, o chat curto aberto, as 10 trocas curto → longo e o chat
 * longo aberto (abrir, nós, heap e rolar até o topo), na mesma ordem e com o mesmo aquecimento da
 * coleta inteira até ali, sem as outras trocas, as teclas e a ociosidade.
 */
async function soLongo(aba) {
  await carregar(aba);
  await avaliar(aba, '__cenario.carga()');
  await avaliar(aba, `__cenario.medirClique(${JSON.stringify(CHAT_A)})`);
  const curtoLongo = await repetir(10, () =>
    avaliar(aba, `__cenario.trocaChat(${JSON.stringify(CHAT_LONGO)})`),
  );
  const longo = await chatLongo(aba);
  return { troca: { curtoLongo }, longo };
}

/** Uma promessa com limite: passou de `ms`, falha dizendo o quê. */
function comPrazo(promessa, ms, oQue) {
  const prazo = { relogio: undefined };
  const estourou = new Promise((_, fail) => {
    prazo.relogio = setTimeout(() => fail(new Error(`${oQue} passou de ${ms / 60_000} min`)), ms);
  });
  return Promise.race([promessa, estourou]).finally(() => clearTimeout(prazo.relogio));
}

/**
 * O que está vivo no fim de um ciclo, de volta às boas-vindas, depois da coleta de lixo (duas, com
 * uma pausa entre elas, para os observers coletados saírem da conta): pelo DevTools, o heap, os nós
 * vivos (no documento e fora dele) e os listeners do JS; pela página, o resto (`vivos`).
 */
async function fimDoCiclo(aba) {
  await aba.enviar('HeapProfiler.collectGarbage');
  await espera(200);
  await aba.enviar('HeapProfiler.collectGarbage');
  const contadores = await aba.enviar('Memory.getDOMCounters');
  const { metrics } = await aba.enviar('Performance.getMetrics');
  const metrica = (nome) => metrics.find((metric) => metric.name === nome)?.value ?? null;
  const pagina = await avaliar(aba, `__cenario.vivos(${JSON.stringify(SANDBOX)})`);
  return {
    heapMB: Math.round(metrica('JSHeapUsedSize') / 10_000) / 100,
    nosVivos: contadores.nodes,
    nosDestacados: contadores.nodes - pagina.nosDocumento,
    documentos: contadores.documents,
    listeners: contadores.jsEventListeners,
    metricas: {
      JSEventListeners: metrica('JSEventListeners'),
      Nodes: metrica('Nodes'),
      JSHeapUsedSize: metrica('JSHeapUsedSize'),
    },
    ...pagina,
  };
}

const em = (expressao, ...args) =>
  `__cenario.${expressao}(${args.map((arg) => JSON.stringify(arg)).join(', ')})`;

/**
 * Um ciclo do cenário 8: abre as 6 janelas pela barra lateral (as 3 primeiras viram colunas, as
 * outras, abas da janela em foco), abre um shell no terminal do sandbox na última, fecha o shell e
 * fecha as janelas, da última à primeira, até voltarem as boas-vindas; no fim, o que está vivo.
 */
async function cicloJanelas(aba) {
  const abrir = [];
  for (const titulo of JANELAS) abrir.push(await avaliar(aba, em('abrirJanela', titulo)));
  const shell = await avaliar(aba, em('abrirShell', SANDBOX));
  const fecharShell = shell.xterm > 0 ? await avaliar(aba, em('fecharShell')) : null;
  const fechar = [];
  for (const titulo of JANELAS.toReversed())
    fechar.push(await avaliar(aba, em('fecharJanela', titulo)));
  await avaliar(aba, '__cenario.assentar(performance.now())');
  const abertas = await avaliar(aba, em('abertas', JANELAS));
  return { abrir, shell, fecharShell, fechar, abertas, fim: await fimDoCiclo(aba) };
}

/**
 * O roteiro do cenário 8: a carga com o `localStorage` limpo, o contexto "Projeto 1" (o que está vivo
 * ali, antes de abrir janelas, é a `partida`), 1 ciclo de aquecimento e os ciclos medidos. Sem shell
 * no aquecimento, para ali: `falha` diz o erro do `terminals:open`.
 */
async function roteiroJanelas(aba) {
  await carregar(aba);
  await avaliar(aba, '__cenario.carga()');
  await avaliar(aba, em('partida'));
  await avaliar(aba, em('medirClique', CONTEXTO));
  await avaliar(aba, em('partida'));
  const area = await avaliar(
    aba,
    '({ largura: innerWidth, altura: innerHeight, escala: devicePixelRatio })',
  );
  await avaliar(aba, '__cenario.assentar(performance.now())');
  const partida = await fimDoCiclo(aba);
  const aquecimento = await cicloJanelas(aba);
  if (aquecimento.shell.falha)
    return { area, falha: aquecimento.shell.falha, partida, aquecimento, ciclos: [] };
  const ciclos = await repetir(CICLOS, () => cicloJanelas(aba));
  return { area, partida, aquecimento, ciclos };
}

/** O cenário 8 numa área de 2560×1440, só durante ele: a área volta ao normal mesmo se falhar. */
async function abrirEFechar(aba) {
  await aba.enviar('Emulation.setDeviceMetricsOverride', AREA);
  try {
    return await comPrazo(roteiroJanelas(aba), PRAZO_JANELAS, 'o cenário 8');
  } finally {
    await aba.enviar('Emulation.clearDeviceMetricsOverride');
  }
}

/** Um clique de mouse no ponto, pelo DevTools (o ponteiro chega, aperta e solta), como a pessoa. */
async function clicar(aba, ponto, button) {
  await aba.enviar('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ponto.x, y: ponto.y });
  const clique = { x: ponto.x, y: ponto.y, button, clickCount: 1 };
  await aba.enviar('Input.dispatchMouseEvent', { type: 'mousePressed', ...clique });
  await aba.enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', ...clique });
}

/**
 * O cenário 9: o menu de um chat da barra lateral, na carga recém-carregada e assentada (o contexto
 * pessoal). Um ciclo, com cliques de mouse de verdade (pelo DevTools), cada um medido desde o
 * `pointerdown`: o clique direito no chat até o menu à mostra, Arquivar até o chat sair da barra e,
 * fora da medida, o desarquivar pelo servidor, até ele voltar. 1 ciclo de aquecimento e 10 medidos.
 */
async function menuDaBarra(aba) {
  await carregar(aba);
  await avaliar(aba, '__cenario.carga()');
  const ciclo = async () => {
    await clicar(aba, await avaliar(aba, em('mirarChat', CHAT_A)), 'right');
    const abrir = await avaliar(aba, em('clicou'));
    await clicar(aba, await avaliar(aba, em('mirarArquivar', CHAT_A)), 'left');
    const arquivar = await avaliar(aba, em('clicou'));
    await avaliar(aba, em('desarquivar', CHAT_A));
    return { abrir, arquivar };
  };
  const aquecimento = await ciclo();
  const ciclos = await repetir(CICLOS_MENU, ciclo);
  return { chat: CHAT_A, aquecimento, ciclos };
}

const mediana = (valores) => {
  const ordem = valores.toSorted((a, b) => a - b);
  return ordem[Math.ceil(ordem.length / 2) - 1];
};

/** As medianas de cada número das repetições de um cenário. */
function medianas(medidas, campos) {
  return Object.fromEntries(campos.map((campo) => [campo, mediana(medidas.map((m) => m[campo]))]));
}

const TROCA = ['ms', 'commits', 'componentes', 'longTasks', 'longTasksMs', 'chamadas'];

const resumoLongo = (longo) => ({ nos: longo.nos, heapMB: longo.heapMB, rolar: longo.rolar });

/** O tempo e as contagens de cada abertura, fechamento e shell que entram no resumo do cenário 8. */
const JANELA = ['ms', 'extras', 'componentes', 'chamadas'];

/** O shell de um ciclo como uma medida só: o botão do dock e, se precisou, o de terminal novo. */
const shellDe = (ciclo) =>
  Object.fromEntries(
    JANELA.map((campo) => [campo, ciclo.shell[campo] + (ciclo.shell.novo?.[campo] ?? 0)]),
  );

/**
 * Se um número cresce ao longo dos ciclos: a mediana dos 5 primeiros e dos 5 últimos (de todas as
 * medidas desses ciclos juntas) e a diferença.
 */
function tendencia(ciclos, medidas) {
  const primeiros = mediana(ciclos.slice(0, 5).flatMap(medidas));
  const ultimos = mediana(ciclos.slice(-5).flatMap(medidas));
  return { primeiros, ultimos, diferenca: ultimos - primeiros };
}

/**
 * Uma contagem do fim do ciclo: o valor do primeiro e do último ciclo e em quantos ciclos ela subiu
 * em relação ao anterior; `degrada` quando o último passa do primeiro e ela subiu na maioria.
 */
function crescimento(ciclos, valor) {
  const valores = ciclos.map(valor);
  const subiram = valores.filter((atual, n) => n > 0 && atual > valores[n - 1]).length;
  const [primeiro, ultimo] = [valores[0], valores.at(-1)];
  return {
    primeiro,
    ultimo,
    subiram,
    degrada: ultimo > primeiro && subiram > (valores.length - 1) / 2,
  };
}

/** As contagens do fim do ciclo que o resumo acompanha, pelo nome. */
const FIM = {
  heapMB: (fim) => fim.heapMB,
  nosDocumento: (fim) => fim.nosDocumento,
  nosVivos: (fim) => fim.nosVivos,
  nosDestacados: (fim) => fim.nosDestacados,
  documentos: (fim) => fim.documentos,
  listeners: (fim) => fim.listeners,
  assinaturas: (fim) => fim.assinaturas,
  intervals: (fim) => fim.timers.intervals,
  timeouts: (fim) => fim.timers.timeouts,
  observers: (fim) => Object.values(fim.observers).reduce((total, vivos) => total + vivos, 0),
  ResizeObserver: (fim) => fim.observers.ResizeObserver ?? 0,
  IntersectionObserver: (fim) => fim.observers.IntersectionObserver ?? 0,
  MutationObserver: (fim) => fim.observers.MutationObserver ?? 0,
  xterm: (fim) => fim.xterm,
  sessoes: (fim) => fim.sessoes,
};

/** O resumo do cenário 8: os tempos (e contagens) por ciclo e as contagens do fim de cada ciclo. */
function resumoJanelas(dados) {
  if (dados.falha) return { area: dados.area, falha: dados.falha };
  const { ciclos } = dados;
  const porCampo = (medidas) =>
    Object.fromEntries(
      JANELA.map((campo) => [
        campo,
        tendencia(ciclos, (ciclo) => medidas(ciclo).map((m) => m[campo])),
      ]),
    );
  return {
    area: dados.area,
    ciclos: ciclos.length,
    abrir: porCampo((ciclo) => ciclo.abrir),
    fechar: porCampo((ciclo) => ciclo.fechar),
    shell: porCampo((ciclo) => [shellDe(ciclo)]),
    partida: Object.fromEntries(
      Object.entries(FIM).map(([nome, valor]) => [nome, valor(dados.partida)]),
    ),
    fim: Object.fromEntries(
      Object.entries(FIM).map(([nome, valor]) => [nome, crescimento(ciclos, (c) => valor(c.fim))]),
    ),
    abertas: Math.max(...ciclos.map((ciclo) => ciclo.abertas)),
  };
}

/** Os números do cenário 9 que se resumem: os tempos (até o efeito na tela e até assentar) e as contagens. */
const MENU = ['viuMs', 'ms', 'commits', 'componentes', 'longTasks', 'longTasksMs', 'chamadas'];

/**
 * O resumo do cenário 9: de abrir e de arquivar, as medianas dos ciclos medidos e, do primeiro, quais
 * componentes renderam, as raízes de cada commit e as chamadas por operação (as contagens se repetem).
 */
function resumoMenu(menu) {
  const de = (acao) => ({
    ...medianas(
      menu.ciclos.map((ciclo) => ciclo[acao]),
      MENU,
    ),
    renders: menu.ciclos[0]?.[acao].renders,
    raizes: menu.ciclos[0]?.[acao].raizes,
    porOperacao: menu.ciclos[0]?.[acao].porOperacao,
  });
  return { chat: menu.chat, abrir: de('abrir'), arquivar: de('arquivar') };
}

function resumir(dados) {
  const carga = ['fcp', 'lcp', 'assentou', 'commits', 'longTasks', 'longTasksMs', 'chamadas'];
  const troca = TROCA;
  if (SO_JANELAS) return { janelas: resumoJanelas(dados.janelas) };
  if (SO_MENU) return { menu: resumoMenu(dados.menu) };
  if (SO_LONGO)
    return {
      curtoLongo: medianas(dados.troca.curtoLongo, troca),
      longo: { abrirMs: dados.longo.abrir.ms, ...resumoLongo(dados.longo) },
    };
  return {
    carga: medianas(dados.carga.medidas, carga),
    curtoCurto: medianas(dados.troca.curtoCurto, troca),
    curtoLongo: medianas(dados.troca.curtoLongo, troca),
    contexto: medianas(dados.troca.contexto, troca),
    teclas: dados.teclas,
    longo: resumoLongo(dados.longo),
    ocioso: dados.ocioso,
    janelas: resumoJanelas(dados.janelas),
    menu: resumoMenu(dados.menu),
  };
}

/**
 * O código medido: o commit da cópia e o que mudou fora dele (`git status`), para cada resultado
 * dizer de onde veio (uma coleta de controle numa worktree antiga tem os scripts desta versão
 * copiados por cima, e eles aparecem aqui).
 */
const git = (...args) =>
  execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8', timeout: 10_000 });

function codigoMedido() {
  const alteracoes = git('status', '--porcelain').split('\n').filter(Boolean);
  return { commit: git('rev-parse', 'HEAD').trim(), limpa: alteracoes.length === 0, alteracoes };
}

const maquina = () => ({
  cpu: cpus()[0]?.model,
  nucleos: cpus().length,
  memoriaGB: Math.round(totalmem() / 2 ** 30),
  carga: loadavg().map((valor) => Math.round(valor * 100) / 100),
});

/** Os cenários pedidos em CENARIOS (sem ele, todos). */
async function escolhidos(aba) {
  if (SO_JANELAS) return { janelas: await abrirEFechar(aba) };
  if (SO_MENU) return { menu: await menuDaBarra(aba) };
  return SO_LONGO ? soLongo(aba) : cenarios(aba);
}

const perfil = mkdtempSync(join(tmpdir(), 'verbo-desempenho-'));
const { chrome, endereco } = abrirChrome(perfil);
try {
  const aba = await conectar(await endereco);
  await aba.enviar('Page.enable');
  await aba.enviar('Performance.enable');
  const antes = maquina();
  const versao = await avaliar(aba, 'navigator.userAgent');
  const dados = await escolhidos(aba);
  const resultado = {
    url,
    codigo: codigoMedido(),
    versao,
    maquina: { antes, depois: maquina() },
    resumo: resumir(dados),
  };
  writeFileSync(saida, `${JSON.stringify({ ...resultado, dados }, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(resultado, null, 2)}\n`);
  aba.fechar();
} finally {
  chrome.kill();
  await espera(500);
  rmSync(perfil, { recursive: true, force: true });
}
