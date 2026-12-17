// Empacota só o servidor do Verbo ADE (sem interface) para Linux x64, depois do `pnpm build`:
// dist/verbo-ade-server-<versão>-linux-x64.tar.gz, com o Node que roda este script, o server.js com
// os chunks dele, os launchers, só os pacotes que o servidor importa em runtime e o install.sh.
// Ao lado vai o `.sha256` dele (formato do sha256sum), para quem baixa conferir. O package.json do
// pacote diz de onde o servidor instalado baixa as versões novas (`releases`, ver releases()).
// A árvore e o que cada parte faz estão em docs/servidor.md (o servidor sem interface).
//
// Uso: pnpm package:server   (ou: pnpm build && node build/server/pack.mjs)
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  readSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { isBuiltin } from 'node:module';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..', '..');
const HERE = import.meta.dirname;
const NAME = 'verbo-ade-server';
/** O sistema do pacote: o Node e os binários nativos que vão dentro são os desta máquina. */
const TARGET = { platform: 'linux', arch: 'x64', libc: 'glibc' };
/** O script do servidor, de onde saem os chunks e os pacotes que ele importa. */
const ENTRY = join('out', 'main', 'server.js');
/** Os launchers que o servidor põe no PATH dos sandboxes (resources/bin/<sistema>). */
const LAUNCHERS = join('resources', 'bin', 'posix');
/** A pasta virtual do pnpm: cada pacote mora em .pnpm/<id>/node_modules, ao lado dos que ele usa. */
const STORE = `${sep}node_modules${sep}.pnpm${sep}`;
/** O que o `pipe` devolve com o servidor parado (RelayProvider.UNAVAILABLE_EXIT_CODE). */
const UNAVAILABLE = 69;

/**
 * O que de um pacote vai, quando não é tudo: do node-pty, só o JavaScript e o addon compilado (o
 * resto são fontes, objetos da compilação e binários de outros sistemas).
 */
const KEPT = {
  'node-pty':
    /^(?:package\.json|LICENSE|lib(?:\/.*)?|build|build\/Release|build\/Release\/[^/]+\.node)$/,
};

function say(line) {
  process.stdout.write(`${line}\n`);
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * De onde o servidor instalado baixa as versões novas: a URL base das releases do repositório que
 * publica o app (o `publish` do electron-builder.yml), `https://github.com/<dono>/<repo>/releases/download`.
 * O servidor monta nela `v<versão>/verbo-ade-server-<versão>-linux-x64.tar.gz` (e o `.sha256`): a
 * interface só diz a versão. `VERBO_RELEASES_URL` troca a URL, só para reproduzir com um servidor HTTP
 * local (`http://127.0.0.1:<porta>`).
 */
function releases() {
  const given = process.env.VERBO_RELEASES_URL;
  if (given) return given.replace(/\/+$/, '');
  const text = readFileSync(join(ROOT, 'electron-builder.yml'), 'utf8');
  const publish = text.slice(text.search(/^publish:/m));
  const owner = /^\s+owner:\s*(\S+)\s*$/m.exec(publish)?.[1];
  const repo = /^\s+repo:\s*(\S+)\s*$/m.exec(publish)?.[1];
  if (!/^\s+provider:\s*github\s*$/m.test(publish) || !owner || !repo)
    fail('O publish do electron-builder.yml não diz o repositório do GitHub (owner e repo).');
  return `https://github.com/${owner}/${repo}/releases/download`;
}

/** Só no sistema do pacote: o Node copiado e os binários nativos não servem a outro. */
function assertHost() {
  const libc = process.report.getReport().header.glibcVersionRuntime ? 'glibc' : 'musl';
  const here = `${process.platform} ${process.arch} (${libc})`;
  if (process.platform !== TARGET.platform || process.arch !== TARGET.arch || libc !== TARGET.libc)
    fail(`O pacote do servidor só é gerado no Linux x64 com glibc (aqui: ${here}).`);
}

/**
 * O Node que vai dentro do pacote é o que roda este script: tem de ser o do projeto (o
 * `.node-version`, o mesmo do CI), e não o que calhar de estar no PATH de quem empacota.
 */
function assertNode() {
  const wanted = readFileSync(join(ROOT, '.node-version'), 'utf8').trim().replace(/^v/, '');
  if (process.versions.node !== wanted)
    fail(
      `O pacote leva o Node que roda este script: use o ${wanted} do .node-version (aqui: ${process.versions.node}).`,
    );
}

/** O sha256 de um arquivo, lido aos pedaços (o pacote não cabe inteiro na memória à toa). */
function sha256Of(file) {
  const hash = createHash('sha256');
  const buffer = Buffer.alloc(4 * 1024 * 1024);
  const fd = openSync(file, 'r');
  try {
    for (let read = readSync(fd, buffer); read > 0; read = readSync(fd, buffer))
      hash.update(buffer.subarray(0, read));
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex');
}

/** O nome do pacote de um import (`@escopo/nome/sub` → `@escopo/nome`). */
function packageOf(specifier) {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

/** O que um arquivo do bundle importa: os imports do topo e os chunks carregados depois. */
function importsOf(file) {
  const code = readFileSync(file, 'utf8');
  const bare = code.matchAll(/^import\s*["']([^"'\n]+)["']/gm);
  const bound = code.matchAll(/^(?:import|export)\b[^'"\n;]*?\bfrom\s*["']([^"'\n]+)["']/gm);
  const lazy = code.matchAll(/\bimport\(\s*["'](\.{1,2}\/[^"'\n]+)["']\s*\)/g);
  return [...bare, ...bound, ...lazy].map((match) => match[1]);
}

/**
 * O servidor como o build o deixou: o server.js, os chunks que ele alcança (relativos) e os pacotes
 * que ficaram de fora do bundle (o electron-vite não embute as dependências).
 */
function bundle() {
  const entry = join(ROOT, ENTRY);
  if (!existsSync(entry)) fail(`Sem ${ENTRY}: rode \`pnpm build\` antes.`);
  const files = new Set([entry]);
  const packages = new Set();
  for (const file of files) {
    for (const specifier of importsOf(file)) {
      if (isBuiltin(specifier)) continue;
      if (!specifier.startsWith('.')) packages.add(packageOf(specifier));
      else if (existsSync(resolve(dirname(file), specifier)))
        files.add(resolve(dirname(file), specifier));
      else fail(`${relative(ROOT, file)} importa ${specifier}, que não existe.`);
    }
  }
  return { files: [...files], packages: [...packages].toSorted() };
}

/** Se a lista de um package.json (`os`, `cpu`, `libc`) aceita o valor; sem lista, aceita tudo. */
function allows(list, value) {
  if (!Array.isArray(list)) return true;
  if (list.includes(`!${value}`)) return false;
  const named = list.filter((item) => !item.startsWith('!'));
  return named.length === 0 || named.includes(value);
}

/** Se o pacote é do sistema do pacote (um binário de outro sistema, ou de outra libc, não vai). */
function fits(manifest) {
  return (
    allows(manifest.os, TARGET.platform) &&
    allows(manifest.cpu, TARGET.arch) &&
    allows(manifest.libc, TARGET.libc)
  );
}

/** Onde um pacote mora no pnpm: o id dele na pasta virtual e a `node_modules` dos vizinhos. */
function locate(path) {
  const real = realpathSync(path);
  const at = real.indexOf(STORE);
  if (at === -1)
    fail(`${path} não está na pasta virtual do pnpm (node_modules/.pnpm): instale com o pnpm.`);
  const id = real.slice(at + STORE.length).split(sep)[0];
  return { real, id, virtual: join(real.slice(0, at + STORE.length), id, 'node_modules') };
}

/** As entradas de uma `node_modules` (as de um escopo, pelo nome inteiro), sem as ocultas. */
function entriesOf(folder) {
  return readdirSync(folder)
    .filter((name) => !name.startsWith('.'))
    .flatMap((name) =>
      name.startsWith('@')
        ? readdirSync(join(folder, name)).map((inner) => `${name}/${inner}`)
        : [name],
    );
}

/**
 * Os pacotes que o servidor alcança, a partir dos que ele importa: na pasta virtual de cada um, os
 * atalhos são exatamente o que o pnpm ligou para ele (dependências, opcionais e pares). Volta cada
 * pasta virtual com o pacote de verdade e os atalhos que vão.
 */
function closure(roots) {
  const found = new Map();
  const queue = roots.map((name) => join(ROOT, 'node_modules', name));
  for (const path of queue) {
    const { id, virtual } = locate(path);
    if (found.has(id)) continue;
    const links = [];
    const own = [];
    for (const name of entriesOf(virtual)) {
      const entry = join(virtual, name);
      if (!lstatSync(entry).isSymbolicLink()) own.push(name);
      else if (existsSync(entry) && fits(readJson(join(entry, 'package.json')))) {
        links.push({ name, target: readlinkSync(entry) });
        queue.push(entry);
      }
    }
    found.set(id, { virtual, own, links });
  }
  return found;
}

/** Copia um pacote, sem o que a tabela `KEPT` deixa de fora. */
function copyPackage(name, from, to) {
  const kept = KEPT[name];
  cpSync(from, to, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (source) => {
      const inside = relative(from, source).split(sep).join('/');
      return inside === '' || kept === undefined || kept.test(inside);
    },
  });
}

/** Monta a `node_modules` do pacote com o mesmo desenho do pnpm: as pastas virtuais e os atalhos. */
function copyModules(stage, roots) {
  const modules = join(stage, 'node_modules');
  const packages = closure(roots);
  for (const [id, { virtual, own, links }] of packages) {
    const target = join(modules, '.pnpm', id, 'node_modules');
    for (const name of own) {
      mkdirSync(dirname(join(target, name)), { recursive: true });
      copyPackage(name, join(virtual, name), join(target, name));
    }
    for (const link of links) {
      mkdirSync(dirname(join(target, link.name)), { recursive: true });
      symlinkSync(link.target, join(target, link.name));
    }
  }
  for (const name of roots) {
    const { id } = locate(join(ROOT, 'node_modules', name));
    const link = join(modules, name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(relative(dirname(link), join(modules, '.pnpm', id, 'node_modules', name)), link);
  }
  return packages.size;
}

/** Um arquivo executável do pacote, copiado de `from`. */
function copyExecutable(from, to) {
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
  chmodSync(to, 0o755);
}

/** A árvore do pacote, numa pasta de trabalho: devolve o que entrou, para o resumo. */
function stageTree(stage, manifest) {
  const { files, packages } = bundle();
  const foreign = packages.filter((name) => manifest.dependencies?.[name] === undefined);
  if (foreign.length > 0)
    fail(
      `O servidor importa ${foreign.join(', ')}, que não está nas dependencies do package.json.`,
    );
  for (const file of files) {
    const target = join(stage, relative(ROOT, file));
    mkdirSync(dirname(target), { recursive: true });
    cpSync(file, target);
  }
  cpSync(join(ROOT, LAUNCHERS), join(stage, LAUNCHERS), { recursive: true });
  copyExecutable(process.execPath, join(stage, 'bin', 'node'));
  copyExecutable(join(HERE, 'verbo-ade-server.sh'), join(stage, 'bin', NAME));
  copyExecutable(join(HERE, 'install.sh'), join(stage, 'install.sh'));
  const description = 'Verbo ADE: o servidor sem interface (headless)';
  const own = {
    name: NAME,
    version: manifest.version,
    description,
    private: true,
    type: 'module',
    releases: releases(),
  };
  writeFileSync(join(stage, 'package.json'), `${JSON.stringify(own, null, 2)}\n`);
  return { files: files.length, packages, modules: copyModules(stage, packages) };
}

/** O que o pacote precisa provar antes de sair: roda dentro dele, com o Node dele. */
const CHECK = `
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node-pty';
// Os binários nativos dos harnesses são achados como o servidor os acha (harness/adapters).
const claude = fileURLToPath(import.meta.resolve('@anthropic-ai/claude-agent-sdk'));
createRequire(claude).resolve('@anthropic-ai/claude-agent-sdk-linux-x64/package.json');
const sdk = fileURLToPath(import.meta.resolve('@openai/codex-sdk'));
const codex = createRequire(sdk).resolve('@openai/codex/package.json');
createRequire(codex).resolve('@openai/codex-linux-x64/package.json');
// O addon do terminal carrega neste Node e abre um terminal de verdade.
const chunks = [];
const terminal = spawn('/bin/sh', ['-c', 'echo pty-ok'], { cols: 80, rows: 24 });
terminal.onData((data) => chunks.push(data));
terminal.onExit(({ exitCode }) => {
  if (exitCode !== 0 || !chunks.join('').includes('pty-ok')) process.exit(1);
  process.stdout.write('ok');
});
`;

/** Roda um comando do pacote numa pasta do usuário vazia, sem o ambiente de quem empacota. */
function runInside(stage, home, command, args) {
  const env = { PATH: process.env.PATH, HOME: home, TMPDIR: home };
  env.VERBO_PRIVATE_DIR = join(home, 'private');
  env.VERBO_CONFIG_DIR = join(home, 'config');
  return spawnSync(command, args, { cwd: stage, env, encoding: 'utf8', timeout: 60_000 });
}

/**
 * Confere o pacote montado, sem instalar nada: os pacotes nativos se acham e carregam no Node dele,
 * e o `pipe`, sem servidor nenhum nas pastas vazias, carrega o servidor inteiro (todos os imports),
 * não escreve nada no stdout e sai com o código de "parado".
 */
function verify(stage) {
  const home = mkdtempSync(join(dirname(stage), 'home-'));
  const script = join(stage, 'check.mjs');
  try {
    writeFileSync(script, CHECK);
    const natives = runInside(stage, home, join(stage, 'bin', 'node'), [script]);
    if (natives.status !== 0 || natives.stdout !== 'ok')
      fail(`Os pacotes nativos não carregam no Node do pacote:\n${natives.stderr}`);
    const piped = runInside(stage, home, join(stage, 'bin', NAME), ['pipe']);
    if (piped.status !== UNAVAILABLE || piped.stdout !== '')
      fail(
        `O \`pipe\` do pacote devia sair com ${UNAVAILABLE}, sem nada no stdout; saiu com ${piped.status}:\n${piped.stdout}${piped.stderr}`,
      );
  } finally {
    rmSync(script, { force: true });
    rmSync(home, { recursive: true, force: true });
  }
}

/** O tamanho como o `ls -lh --si` e as páginas de download o mostram (1 MB = 1.000.000 bytes). */
function megabytes(bytes) {
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function main() {
  assertHost();
  assertNode();
  const manifest = readJson(join(ROOT, 'package.json'));
  const dist = join(ROOT, 'dist');
  mkdirSync(dist, { recursive: true });
  const archive = join(
    dist,
    `${NAME}-${manifest.version}-${TARGET.platform}-${TARGET.arch}.tar.gz`,
  );
  const work = mkdtempSync(join(dist, `${NAME}-`));
  try {
    const stage = join(work, NAME);
    mkdirSync(stage);
    const staged = stageTree(stage, manifest);
    say(`Servidor: ${staged.files} arquivo(s) do build; pacotes: ${staged.packages.join(', ')}`);
    say(`node_modules: ${staged.modules} pacote(s), com os que eles usam`);
    verify(stage);
    say('Conferido: os nativos carregam no Node do pacote e o pipe responde sem servidor.');
    // O dono dos arquivos não vai no pacote: quem extrai é o dono.
    const owner = ['--owner=0', '--group=0', '--numeric-owner'];
    execFileSync('tar', ['-czf', archive, ...owner, '-C', work, NAME], { stdio: 'inherit' });
    // O resumo vai ao lado, no formato do sha256sum: `sha256sum -c <arquivo>.sha256` confere.
    const digest = sha256Of(archive);
    writeFileSync(`${archive}.sha256`, `${digest}  ${basename(archive)}\n`);
    say(`${relative(ROOT, archive)} (${megabytes(statSync(archive).size)})`);
    say(`sha256: ${digest}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

main();
