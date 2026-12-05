import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { aggregateProblems } from './aggregates.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks.' },
      'renderer/src/modules/*/reducers': { role: 'reducer', description: 'Os estados puros.' },
      'renderer/src/design-system/primitives': { role: 'primitive', description: 'O HTML.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-aggregates-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const HINT =
  'O renderer só mostra: o número pronto (a mediana, a contagem por estado, a soma) vem do servidor, por uma operação do contrato (como metrics.summary ou tests.queue), e um cliente remoto não reimplementa nada. O estado da própria interface (um layout) mora num reducer.';

const COMPONENT = 'src/renderer/src/modules/projects/components/queue.component.tsx';
const HOOK = 'src/renderer/src/modules/projects/hooks/use-queue.hook.ts';

describe('aggregateProblems', () => {
  test('[AGGREG-BUS-U01] folding, grouping and counting in a component or hook are reported at their line', () => {
    const project = app({
      [COMPONENT]: [
        'const total = runs.reduce((sum, run) => sum + run.cost, 0);',
        'const byDay = Map.groupBy(tasks, (task) => task.day);',
        "const up = runs.filter((run) => run.status === 'running').length;",
        '',
      ].join('\n'),
      [HOOK]: [
        'const byState = Object.groupBy(runs, (run) => run.status);',
        'const last = items.reduceRight((one) => one);',
        '',
      ].join('\n'),
    });
    expect(aggregateProblems(project)).toStrictEqual([
      {
        code: 'VERBO-S032',
        location: `${COMPONENT}:1`,
        message: '.reduce(): o renderer agrega dados.',
        hint: HINT,
      },
      {
        code: 'VERBO-S032',
        location: `${COMPONENT}:2`,
        message: 'Map.groupBy(): o renderer agrega dados.',
        hint: HINT,
      },
      {
        code: 'VERBO-S032',
        location: `${COMPONENT}:3`,
        message: '.filter(…).length: o renderer agrega dados.',
        hint: HINT,
      },
      {
        code: 'VERBO-S032',
        location: `${HOOK}:1`,
        message: 'Object.groupBy(): o renderer agrega dados.',
        hint: HINT,
      },
      {
        code: 'VERBO-S032',
        location: `${HOOK}:2`,
        message: '.reduceRight(): o renderer agrega dados.',
        hint: HINT,
      },
    ]);
  });

  test('[AGGREG-BUS-U02] showing what is ready, filtering, mapping and sorting are fine', () => {
    const project = app({
      [COMPONENT]: [
        'const shown = runs.filter((run) => run.visible).map((run) => run.name);',
        'const sorted = names.toSorted((a, b) => a.localeCompare(b));',
        'const size = runs.length;',
        'const total = queue.suites.passed;',
        'const other = runs[reduce].length;',
        '',
      ].join('\n'),
    });
    expect(aggregateProblems(project)).toStrictEqual([]);
  });

  test('[AGGREG-BUS-U03] primitives draw and reducers decide: they may fold', () => {
    const project = app({
      'src/renderer/src/design-system/primitives/donut.primitive.tsx':
        'const total = parts.reduce((sum, part) => sum + part.value, 0);\n',
      'src/renderer/src/modules/agents/reducers/tiles.reducer.ts':
        'const total = weights.reduce((sum, weight) => sum + weight, 0);\n',
    });
    expect(aggregateProblems(project)).toStrictEqual([]);
  });
});
