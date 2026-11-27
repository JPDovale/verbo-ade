import { readFileSync } from 'node:fs';
import { readManifest } from '../shared/manifest.js';
import { writeFormat } from '../gates/format.js';
import { GATES, isGate, runGates, type RunOptions } from '../gates/run.js';
import { readBaseline, caseLosses, writeBaseline } from '../tests/baseline.js';
import { readDefinitions, syncDefinitions, writeDefinitions } from '../tests/definitions.js';
import { checkTests } from '../tests/gate.js';
import { packageFiles, testPackages } from '../tests/packages.js';
import { stringOption, type Args } from './args.js';
import { commitMessageProblem, installHooks } from './hooks.js';
import { formatOutcome, formatProblem, formatSummary } from './report.js';

export type Write = (text: string) => void;

/**
 * Os gates, cada um mostrado quando termina, e o resumo: 1 se algum reprovou. Os comandos recebem o
 * que conduzem (gates, specs, Prettier, git) com os reais por padrão: as specs deles passam dublês.
 */
async function runAndReport(
  gates: typeof runGates,
  names: Parameters<typeof runGates>[0],
  options: RunOptions,
  write: Write,
): Promise<number> {
  const outcomes = await gates(names, options, (outcome) => write(formatOutcome(outcome)));
  write(formatSummary(outcomes));
  return outcomes.some((outcome) => outcome.status === 'fail') ? 1 : 0;
}

/** `check [gates…]`: os gates pedidos (todos, sem nome); as specs, só as afetadas (ou `--full`). */
export async function check(
  root: string,
  args: Args,
  write: Write,
  gates: typeof runGates = runGates,
): Promise<number> {
  const unknown = args.positionals.filter((name) => !isGate(name));
  if (unknown.length > 0)
    throw new Error(`Gate desconhecido: ${unknown.join(', ')} (gates: ${GATES.join(', ')}).`);
  const names = args.positionals.length === 0 ? [...GATES] : args.positionals.filter(isGate);
  const base = stringOption(args, 'base');
  const options = {
    root,
    manifest: readManifest(root),
    base,
    diff: { kind: 'working', base } as const,
    full: args.options.get('full') === true,
  };
  return await runAndReport(gates, names, options, write);
}

/** `test sync`: as definições de cada pacote acompanhando os alvos. */
export function syncTests(root: string, write: Write): number {
  const manifest = readManifest(root);
  testPackages(root, manifest).forEach((pkg) => {
    const synced = syncDefinitions(packageFiles(pkg, manifest).targets, readDefinitions(pkg.root));
    writeDefinitions(pkg.root, synced.definitions);
    synced.added.forEach((file) => write(`+ ${pkg.dir ? `${pkg.dir}/` : ''}${file}`));
    synced.removed.forEach((file) => write(`- ${pkg.dir ? `${pkg.dir}/` : ''}${file}`));
  });
  return 0;
}

/** `test`: roda todas as specs e grava a baseline (perdas só com --accept-losses). */
export function test(
  root: string,
  args: Args,
  write: Write,
  run: typeof checkTests = checkTests,
): number {
  const runs = run(root, readManifest(root), { compareBaseline: false, scope: 'all' });
  const accept = args.options.get('accept-losses') === true;
  const results = runs.map((pkgRun) => {
    pkgRun.problems.forEach((item) => write(formatProblem(item)));
    const losses = caseLosses(readBaseline(pkgRun.pkg.root).cases, pkgRun.cases);
    losses.forEach((loss) => write(`    perda: ${loss}`));
    if (pkgRun.failed || pkgRun.problems.length > 0 || (losses.length > 0 && !accept)) return 1;
    writeBaseline(pkgRun.pkg.root, { version: 1, cases: pkgRun.cases });
    write(`✔ ${pkgRun.pkg.name}: ${Object.keys(pkgRun.cases).length} casos gravados`);
    return 0;
  });
  return Math.max(0, ...results);
}

export async function format(
  root: string,
  write: Write,
  prettier: typeof writeFormat = writeFormat,
): Promise<number> {
  const ok = await prettier(root);
  write(ok ? '✔ formatado' : '✖ o Prettier falhou');
  return ok ? 0 : 1;
}

export function hooks(
  root: string,
  write: Write,
  install: typeof installHooks = installHooks,
): number {
  const installed = install(root);
  const messages = {
    installed: '✔ hooks do git apontando para .quality/hooks',
    'not-a-repository': '– não é um repositório git: hooks não instalados',
    'kept-other': `⚠ core.hooksPath já aponta para ${installed.current ?? ''}: hooks do Verbo ADE não instalados`,
  };
  write(messages[installed.result]);
  return 0;
}

export function commitMsg(file: string, write: Write): number {
  const problem = commitMessageProblem(readFileSync(file, 'utf8'));
  if (problem === undefined) return 0;
  write(`✖ ${problem}\n  → Exemplo: feat(agents): abre uma sessão de agente por projeto`);
  return 1;
}
