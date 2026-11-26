import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import type { Outcome } from './outcome.js';
import { GATES, isGate, runGates, type RunOptions } from './run.js';

const made: string[] = [];

afterEach(() => {
  made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const BLOCK = `${Array.from(
  { length: 12 },
  (_, index) => `export const value${index} = compute(${index}, "item-${index}", [${index}]);`,
).join('\n')}\n`;

function repository(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-run-'));
  made.push(root);
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

function manifest(tools: Manifest['tools']): Manifest {
  return {
    version: 1,
    app: {
      entries: {},
      folders: {},
      packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    },
    tools,
  };
}

function options(root: string, overrides: Partial<RunOptions> = {}): RunOptions {
  return {
    root,
    manifest: manifest({}),
    mutation: 'off',
    base: undefined,
    diff: { kind: 'working', base: undefined },
    full: false,
    ...overrides,
  };
}

/** Roda os gates e devolve o que cada aviso recebeu e o que a chamada devolveu. */
async function run(names: Parameters<typeof runGates>[0], given: RunOptions) {
  const seen: Outcome[] = [];
  const outcomes = await runGates(names, given, (outcome) => seen.push(outcome));
  return { seen, outcomes };
}

function summary(outcome: Outcome | undefined): readonly unknown[] {
  return [outcome?.name, outcome?.status, outcome?.detail, outcome?.problems.map((p) => p.code)];
}

const structurePass: Outcome = {
  name: 'structure',
  status: 'pass',
  detail: 'a estrutura segue o manifesto',
  problems: [],
};

describe('gates', () => {
  test('[RUN-BUS-U01] the gates, in the order they run', () => {
    expect(GATES).toStrictEqual([
      'structure',
      'types',
      'lint',
      'format',
      'dead-code',
      'duplication',
      'tests',
      'diff',
    ]);
  });

  test('[RUN-BUS-U02] isGate knows only the gate names', () => {
    expect(GATES.map(isGate)).toStrictEqual(GATES.map(() => true));
    expect(isGate('nope')).toBe(false);
    expect(isGate('')).toBe(false);
  });
});

describe('runGates', () => {
  test('[RUN-BUS-U03] runs the asked gate and reports it as it ends', async () => {
    const result = await run(['structure'], options(repository({})));
    expect(result).toStrictEqual({ seen: [structurePass], outcomes: [structurePass] });
  });

  test('[RUN-BUS-U04] no names run nothing', async () => {
    expect(await run([], options(repository({})))).toStrictEqual({ seen: [], outcomes: [] });
  });

  test('[RUN-BUS-U05] gates run in the GATES order, and a broken gate fails with its error', async () => {
    const broken: Outcome = {
      name: 'diff',
      status: 'fail',
      detail: 'o gate não rodou',
      problems: [
        {
          code: 'gate-error',
          location: 'diff',
          message: 'O git não compara com a base "4b825dc642cb6eb9a060e54bf8d69288fbee4904".',
          hint: 'Corrija o erro acima e rode de novo.',
        },
      ],
    };
    const result = await run(['diff', 'structure'], options(repository({})));
    expect(result).toStrictEqual({
      seen: [structurePass, broken],
      outcomes: [structurePass, broken],
    });
  });

  test('[RUN-BUS-U06] the diff gate compares in the given mode', async () => {
    const root = repository({ '.quality/quality.json': '{}\n' });
    execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'ignore' });
    const result = await run(['diff'], options(root, { diff: { kind: 'staged' } }));
    expect(result.outcomes).toStrictEqual([
      { name: 'diff', status: 'pass', detail: 'nada a revisar', problems: [] },
    ]);
  });

  test('[RUN-BUS-U07] the types gate runs the TypeScript projects', async () => {
    const result = await run(['types'], options(repository({})));
    expect(summary(result.outcomes[0])).toStrictEqual([
      'types',
      'fail',
      '4 problema(s)',
      ['tsc', 'tsc', 'tsc', 'tsc'],
    ]);
  }, 60_000);

  test('[RUN-BUS-U08] the lint and format gates run on the repository', async () => {
    const result = await run(['format', 'lint'], options(repository({ 'src/a.ts': BLOCK })));
    expect(result.outcomes).toStrictEqual([
      { name: 'lint', status: 'pass', detail: 'sem problemas de lint', problems: [] },
      { name: 'format', status: 'pass', detail: 'tudo formatado', problems: [] },
    ]);
  }, 60_000);

  test('[RUN-BUS-U09] the dead-code gate runs Knip on the repository', async () => {
    const result = await run(['dead-code'], options(repository({})));
    expect(summary(result.outcomes[0])).toStrictEqual([
      'dead-code',
      'fail',
      'o gate não rodou',
      ['gate-error'],
    ]);
  }, 60_000);

  test('[RUN-BUS-U10] the duplication gate looks only at src and at every tool', async () => {
    const root = repository({
      'src/a.ts': BLOCK,
      'tools/mini/src/b.ts': BLOCK,
      'scripts/c.ts': BLOCK,
    });
    const given = options(root, {
      manifest: manifest({ mini: { folders: { '.': 'A pasta única da ferramenta.' } } }),
    });
    const result = await run(['duplication'], given);
    expect(result.outcomes).toStrictEqual([
      {
        name: 'duplication',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'duplicate',
            location: 'src/a.ts:1',
            message: 'As linhas 1-12 repetem tools/mini/src/b.ts:1-12 (12 linhas).',
            hint: 'Reaproveite o código que já existe (uma função, um tipo) em vez de copiá-lo.',
          },
        ],
      },
    ]);
  }, 60_000);

  test('[RUN-BUS-U11] the tests gate gets the mutation scope and the base', async () => {
    const result = await run(
      ['tests'],
      options(repository({}), { mutation: 'changed', base: 'nope' }),
    );
    expect(result.outcomes).toStrictEqual([
      {
        name: 'tests',
        status: 'fail',
        detail: 'o gate não rodou',
        problems: [
          {
            code: 'gate-error',
            location: 'tests',
            message: 'Base desconhecida "nope": o git não compara a branch com ela.',
            hint: 'Corrija o erro acima e rode de novo.',
          },
        ],
      },
    ]);
  });

  test('[RUN-BUS-U12] the tests gate runs after the others, and every gate is still reported in the GATES order', async () => {
    const result = await run(
      ['tests', 'diff', 'structure'],
      options(repository({}), { base: 'nope' }),
    );
    const order = [
      ['structure', 'pass', 'a estrutura segue o manifesto', []],
      ['tests', 'fail', 'o gate não rodou', ['gate-error']],
      ['diff', 'fail', 'o gate não rodou', ['gate-error']],
    ];
    expect(result.seen.map(summary)).toStrictEqual(order);
    expect(result.outcomes.map(summary)).toStrictEqual(order);
  });

  test('[RUN-BUS-U13] the static gates start at once, last ones first, and tests only after they all end', async () => {
    const events: string[] = [];
    const release = { lint: (): void => undefined };
    const lintEnds = new Promise<void>((resolve) => {
      release.lint = resolve;
    });
    const gate =
      (name: string, ends: Promise<void> = Promise.resolve()) =>
      async (): Promise<Outcome> => {
        events.push(`start ${name}`);
        await ends;
        events.push(`end ${name}`);
        return { name, status: 'pass', detail: name, problems: [] };
      };
    const runners: NonNullable<Parameters<typeof runGates>[3]> = {
      structure: gate('structure'),
      types: gate('types'),
      lint: gate('lint', lintEnds),
      format: gate('format'),
      'dead-code': gate('dead-code'),
      duplication: gate('duplication'),
      tests: gate('tests'),
      diff: gate('diff'),
    };
    const seen: string[] = [];
    const running = runGates(
      ['tests', 'lint', 'structure'],
      options(repository({})),
      (outcome) => seen.push(outcome.name),
      runners,
    );
    expect(events).toStrictEqual(['start lint', 'start structure']);
    release.lint();
    await running;
    expect(events).toStrictEqual([
      'start lint',
      'start structure',
      'end structure',
      'end lint',
      'start tests',
      'end tests',
    ]);
    expect(seen).toStrictEqual(['structure', 'lint', 'tests']);
  });
});
