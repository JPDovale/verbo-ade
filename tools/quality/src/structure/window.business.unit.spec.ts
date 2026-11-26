import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { windowProblems } from './window.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {
      'src/renderer/src/main.tsx': 'A entrada do renderer.',
      'src/renderer/index.html': 'A página que o renderer carrega.',
    },
    folders: {
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas do módulo.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso do módulo.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: ['react'], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'imago-window-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const HOOK = 'src/renderer/src/modules/system/hooks/use-versions.hook.ts';
const VIEW = 'src/renderer/src/modules/home/views/welcome.view.tsx';
const ENTRY = 'src/renderer/src/main.tsx';

const BRIDGE_CALL =
  'export function useVersions() {\n  return window.imago.system.versions({});\n}\n';

function outside(location: string) {
  return {
    code: 'IMAGO-S013',
    location,
    message: 'window.imago usado fora de um hook.',
    hint: 'Chame a ponte num hook (renderer/src/modules/<módulo>/hooks) e use o hook aqui.',
  };
}

function legacy(location: string, name: string) {
  return {
    code: 'IMAGO-S013',
    location,
    message: `${name} não existe: a ponte é window.imago.`,
    hint: 'Use um hook que chame window.imago.<módulo>.<operação>().',
  };
}

describe('windowProblems', () => {
  test('[WINDOW-BUS-U01] the bridge called inside a hook, and views that use the hook, pass', () => {
    const project = app({
      [HOOK]: BRIDGE_CALL,
      [VIEW]: 'export function WelcomeView() {\n  return useVersions();\n}\n',
      [ENTRY]: 'document.getElementById("root");\n',
    });
    expect(windowProblems(project)).toStrictEqual([]);
  });

  test('[WINDOW-BUS-U02] window.imago in a view or in the entry is reported with its line', () => {
    const project = app({
      [HOOK]: BRIDGE_CALL,
      [VIEW]: 'export function WelcomeView() {\n  return window.imago.system.versions({});\n}\n',
      [ENTRY]: 'const a = 1;\n\nvoid window.imago;\n',
    });
    expect(windowProblems(project)).toStrictEqual([outside(`${ENTRY}:3`), outside(`${VIEW}:2`)]);
  });

  test('[WINDOW-BUS-U03] window.electron and window.api are reported anywhere in the renderer', () => {
    const project = app({
      [HOOK]: 'export function useVersions() {\n  return window.electron.versions;\n}\n',
      [VIEW]: 'export function WelcomeView() {\n  window.imago;\n  return window.api;\n}\n',
    });
    expect(windowProblems(project)).toStrictEqual([
      legacy(`${VIEW}:3`, 'window.api'),
      outside(`${VIEW}:2`),
      legacy(`${HOOK}:2`, 'window.electron'),
    ]);
  });

  test('[WINDOW-BUS-U04] outside the renderer the rule does not apply', () => {
    const project = app({
      'src/main/modules/system/services/versions.service.ts':
        'export const a = window.imago;\nexport const b = window.electron;\n',
      'src/preload/index.ts': 'export const c = window.api;\n',
    });
    expect(windowProblems(project)).toStrictEqual([]);
  });

  test('[WINDOW-BUS-U05] files that are not read as code, like the page and the specs, are skipped', () => {
    const project = app({
      'src/renderer/index.html': '<script>window.imago; window.api;</script>\n',
      'src/renderer/src/modules/home/views/welcome.view.business.unit.spec.tsx':
        'window.imago;\nwindow.electron;\n',
    });
    expect(windowProblems(project)).toStrictEqual([]);
  });

  test('[WINDOW-BUS-U06] other members of window and a computed access are not the bridge', () => {
    const project = app({
      [VIEW]: 'window.location;\nwindow["imago"];\nother.imago;\nimago.window;\n',
    });
    expect(windowProblems(project)).toStrictEqual([]);
  });
});
