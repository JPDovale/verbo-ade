import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { textProblems } from './texts.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks.' },
      'renderer/src/modules/*/catalogs': { role: 'catalog', description: 'Os textos.' },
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
  const root = mkdtempSync(join(tmpdir(), 'verbo-texts-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const HINT =
  'O texto que a pessoa lê vem do catálogo do idioma (`catalogs/<idioma>.catalog.ts`), pelo hook de texto do módulo: os dois idiomas ficam lado a lado e nenhuma frase escapa da tradução.';

const VIEW = 'src/renderer/src/modules/shell/views/app.view.tsx';

function loose(line: number, text: string) {
  return {
    code: 'VERBO-S033',
    location: `${VIEW}:${String(line)}`,
    message: `O texto "${text}" está escrito na tela, fora dos catálogos.`,
    hint: HINT,
  };
}

describe('textProblems', () => {
  test('[TEXTS-BUS-U01] text written in the JSX, in a child expression or in a visible prop is reported', () => {
    const project = app({
      [VIEW]: [
        'const a = <Text>',
        '  Verbo ADE',
        '</Text>;',
        "const b = <Text>{'Loading…'}</Text>;",
        'const c = <Button label="Close" />;',
        "const d = <Field placeholder={'Search'} aria-label={`Find ${what}`} />;",
        '',
      ].join('\n'),
    });
    expect(textProblems(project)).toStrictEqual([
      loose(1, 'Verbo ADE'),
      loose(4, 'Loading…'),
      loose(5, 'Close'),
      loose(6, 'Search'),
      loose(6, 'Find'),
    ]);
  });

  test('[TEXTS-BUS-U02] text from the catalog, symbols, numbers and other props are fine', () => {
    const project = app({
      [VIEW]: [
        'const a = <Text>{wording.title}</Text>;',
        'const b = <Text>{`#${number} · ${name}`}</Text>;',
        'const c = <Button label={wording.close} variant="quiet" tone="muted" />;',
        "const d = <Text>{' · '}42</Text>;",
        '',
      ].join('\n'),
    });
    expect(textProblems(project)).toStrictEqual([]);
  });

  test('[TEXTS-BUS-U03] hooks, catalogs and primitives are not composing views: they are not checked', () => {
    const project = app({
      'src/renderer/src/modules/shell/hooks/use-wording.hook.ts':
        "const error = { message: 'Unavailable.' };\n",
      'src/renderer/src/modules/shell/catalogs/en.catalog.ts':
        "export const enCatalog = { title: 'Verbo ADE' };\n",
      'src/renderer/src/design-system/primitives/brand.primitive.tsx':
        'const a = <span>Verbo ADE</span>;\n',
    });
    expect(textProblems(project)).toStrictEqual([]);
  });
});
