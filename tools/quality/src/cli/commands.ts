import { readFileSync } from 'node:fs';
import { readManifest } from '../shared/manifest.js';
import { changedLines } from '../shared/git.js';
import { writeFormat } from '../gates/format.js';
import { GATES, isGate, runGates, type GateName } from '../gates/run.js';
import { readBaseline, caseLosses, writeBaseline } from '../tests/baseline.js';
import { readDefinitions, syncDefinitions, writeDefinitions } from '../tests/definitions.js';
import { checkTests } from '../tests/gate.js';
import type { MutationScope } from '../tests/mutation.js';
import { packageFiles, testPackages } from '../tests/packages.js';
import { stringOption, type Args } from './args.js';
import { commitMessageProblem, installHooks } from './hooks.js';
import { formatOutcome, formatProblem, formatSummary } from './report.js';

export type Write = (text: string) => void;

const SCOPES = new Set<string>(['off', 'changed', 'all']);

function mutationScope(args: Args, fallback: MutationScope): MutationScope {
  const value = stringOption(args, 'mutation') ?? fallback;
  if (!SCOPES.has(value))
    throw new Error(`--mutation aceita off, changed ou all (não "${value}").`);
  return value as MutationScope;
}

/** `check [gates…]`: os gates pedidos (todos, sem nome), com mutação nos arquivos alterados. */
export async function check(root: string, args: Args, write: Write): Promise<number> {
  const unknown = args.positionals.filter((name) => !isGate(name));
  if (unknown.length > 0)
    throw new Error(`Gate desconhecido: ${unknown.join(', ')} (gates: ${GATES.join(', ')}).`);
  const names = args.positionals.length === 0 ? [...GATES] : args.positionals.filter(isGate);
  const base = stringOption(args, 'base');
  const options = {
    root,
    manifest: readManifest(root),
    mutation: mutationScope(args, 'changed'),
    base,
    diff: { kind: 'working', base } as const,
  };
  const outcomes = await runGates(names, options, (outcome) => write(formatOutcome(outcome)));
  write(formatSummary(outcomes));
  return outcomes.some((outcome) => outcome.status === 'fail') ? 1 : 0;
}

/** `pre-commit`: todos os gates, sem mutação, com a política de diff sobre o que está staged. */
export async function preCommit(root: string, write: Write): Promise<number> {
  const options = {
    root,
    manifest: readManifest(root),
    mutation: 'off',
    base: undefined,
    diff: { kind: 'staged' },
  } as const;
  const outcomes = await runGates([...GATES] satisfies GateName[], options, (outcome) =>
    write(formatOutcome(outcome)),
  );
  write(formatSummary(outcomes));
  return outcomes.some((outcome) => outcome.status === 'fail') ? 1 : 0;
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

/** `test`: roda as specs, grava a baseline (perdas só com --accept-losses) e, com --mutation, os scores. */
export async function test(root: string, args: Args, write: Write): Promise<number> {
  const manifest = readManifest(root);
  const mutation = mutationScope(args, 'off');
  const changed =
    mutation === 'changed' ? changedLines(root, stringOption(args, 'base')) : new Map();
  const runs = await checkTests(root, manifest, { mutation, changed, compareBaseline: false });
  const accept = args.options.get('accept-losses') === true;
  const results = runs.map((run) => {
    run.problems.forEach((item) => write(formatProblem(item)));
    const recorded = readBaseline(run.pkg.root);
    const losses = caseLosses(recorded.cases, run.cases);
    losses.forEach((loss) => write(`    perda: ${loss}`));
    if (run.failed || run.problems.length > 0 || (losses.length > 0 && !accept)) return 1;
    const whole = run.mutations.filter((item) => !item.partial);
    const mutationScores = Object.fromEntries(
      whole.map(({ file, score, mutants, survived }) => [file, { score, mutants, survived }]),
    );
    writeBaseline(run.pkg.root, {
      version: 1,
      cases: run.cases,
      mutation: { ...recorded.mutation, ...mutationScores },
    });
    write(
      `✔ ${run.pkg.name}: ${Object.keys(run.cases).length} casos gravados${whole.length > 0 ? `, ${whole.length} score(s) de mutação` : ''}`,
    );
    return 0;
  });
  return Math.max(0, ...results);
}

export function format(root: string, write: Write): number {
  const ok = writeFormat(root);
  write(ok ? '✔ formatado' : '✖ o Prettier falhou');
  return ok ? 0 : 1;
}

export function hooks(root: string, write: Write): number {
  const installed = installHooks(root);
  const messages = {
    installed: '✔ hooks do git apontando para .imago/hooks',
    'not-a-repository': '– não é um repositório git: hooks não instalados',
    'kept-other': `⚠ core.hooksPath já aponta para ${installed.current ?? ''}: hooks do Imago não instalados`,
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
