import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { timerProblems } from './timers.js';

const SAMPLE = 'src/renderer/src/shared/hooks/use-sample.hook.ts';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
      'renderer/src/shared/hooks': { role: 'hook', description: 'Os hooks de todos.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'As peças.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    timers: [SAMPLE],
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>, manifest = MANIFEST): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-timers-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, manifest);
}

const HINT =
  'O estado do app chega pelos eventos do servidor (o store dos recursos, em renderer/src/shared/hooks): assine o evento do recurso. Uma medida de fora do app (sem evento) passa pela amostragem declarada em app.timers de .quality/quality.json.';

const HOOK = 'src/renderer/src/modules/chats/hooks/use-list.hook.ts';

describe('timerProblems', () => {
  test('[TIMERS-BUS-U01] a hook that reads again by a clock is reported at its line', () => {
    const project = app({
      [HOOK]: [
        'export function useList() {',
        '  const timer = setInterval(read, 1000);',
        '  const later = window.setTimeout(read, 5);',
        '  requestAnimationFrame(draw);',
        '}',
        '',
      ].join('\n'),
      [SAMPLE]: 'export function useSample() { setInterval(tick, 1000); }\n',
    });
    expect(timerProblems(project)).toStrictEqual([
      {
        code: 'VERBO-S028',
        location: `${HOOK}:2`,
        message: 'O hook usa setInterval: um laço de releitura.',
        hint: HINT,
      },
      {
        code: 'VERBO-S028',
        location: `${HOOK}:3`,
        message: 'O hook usa setTimeout: um laço de releitura.',
        hint: HINT,
      },
    ]);
  });

  test('[TIMERS-BUS-U02] components are not hooks, and a declared timer that is not a hook is reported', () => {
    const project = app(
      {
        'src/renderer/src/modules/chats/components/copy.component.tsx':
          'export function CopyComponent() { setTimeout(done, 1000); }\n',
      },
      { ...MANIFEST, app: { ...MANIFEST.app, timers: [SAMPLE] } },
    );
    expect(timerProblems(project)).toStrictEqual([
      {
        code: 'VERBO-S028',
        location: '.quality/quality.json',
        message: `app.timers declara ${SAMPLE}, que não é um hook do renderer.`,
        hint: 'Tire a declaração, ou aponte o hook da amostragem.',
      },
    ]);
  });
});
