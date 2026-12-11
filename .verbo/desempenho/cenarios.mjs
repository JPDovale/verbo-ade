// Os cenários da medição de desempenho (docs/desempenho.md), de ponta a ponta: abre um Chrome sem
// janela (headless, perfil novo e temporário, 1280×800), conduz a interface servida pelo producao.sh
// (ou pelo `pnpm dev:web`) pelo protocolo do DevTools e lê o instrumento do modo web em cada cenário:
// a carga (1 de aquecimento e 5 medidas), as trocas de chat e de contexto (10 cada), as 100 teclas no
// composer, o chat longo aberto e a ociosidade de 60 s. Precisa da carga sintética (carga.sh) no
// servidor do sandbox. Grava o JSON com cada repetição e imprime o resumo (as medianas).
//
// Uso: node .verbo/desempenho/cenarios.mjs <url da página> <arquivo .json de saída>
//      (CHROME=<binário> troca o Chrome; o padrão é google-chrome; CENARIOS=longo roda só os do
//      chat longo: a troca curto → longo e o chat longo aberto)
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
  return { carga, troca: { curtoCurto, curtoLongo, contexto }, teclas, longo, ocioso };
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

function resumir(dados) {
  const carga = ['fcp', 'lcp', 'assentou', 'commits', 'longTasks', 'longTasksMs', 'chamadas'];
  const troca = TROCA;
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

const perfil = mkdtempSync(join(tmpdir(), 'verbo-desempenho-'));
const { chrome, endereco } = abrirChrome(perfil);
try {
  const aba = await conectar(await endereco);
  await aba.enviar('Page.enable');
  await aba.enviar('Performance.enable');
  const antes = maquina();
  const versao = await avaliar(aba, 'navigator.userAgent');
  const dados = SO_LONGO ? await soLongo(aba) : await cenarios(aba);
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
