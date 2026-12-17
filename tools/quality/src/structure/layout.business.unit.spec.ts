import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { FolderDeclaration, Manifest } from '../shared/manifest.js';
import { layoutProblems } from './layout.js';
import { loadApp, type AppProject } from './project.js';

type Folders = Readonly<Record<string, FolderDeclaration>>;
type Entries = Readonly<Record<string, string>>;

const FOLDERS: Folders = {
  'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
  'main/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
  'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
  'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
  'renderer/src/assets': { role: 'asset', description: 'Estilos e imagens do renderer.' },
  'renderer/src/design-system': { role: 'tokens', description: 'Os tokens do tema.' },
};

const ENTRIES: Entries = { 'src/main/index.ts': 'A montagem do processo principal.' };

const BASE: Readonly<Record<string, string>> = {
  'src/main/index.ts': '',
  'src/shared/kernel/result.ts': '',
  'src/shared/kernel/result.business.unit.spec.ts': '',
  'src/main/shared/providers/runtime/runtime.provider.ts': '',
  'src/main/modules/system/services/versions.service.ts': '',
  'src/main/modules/system/services/versions.service.business.unit.spec.ts': '',
  'src/main/modules/system/services/versions.business.e2e.spec.ts': '',
  'src/renderer/src/modules/system/hooks/use-versions.hook.ts': '',
  'src/renderer/src/modules/system/hooks/use-versions.hook.business.unit.spec.tsx': '',
  'src/renderer/src/assets/main.css': '',
  'src/renderer/src/assets/wavy-lines.svg': '',
  'src/renderer/src/design-system/tokens.css': '',
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(
  extra: Readonly<Record<string, string>>,
  folders: Folders = FOLDERS,
  entries: Entries = ENTRIES,
): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-layout-'));
  roots.push(root);
  Object.entries({ ...BASE, ...extra }).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  const manifest: Manifest = {
    version: 1,
    app: {
      entries,
      folders,
      packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    },
    tools: {},
  };
  return loadApp(root, manifest);
}

function S001(location: string, message: string, hint: string) {
  return { code: 'VERBO-S001', location, message, hint };
}

function renamed(location: string, message: string) {
  return { code: 'VERBO-S002', location, message, hint: 'Renomeie o arquivo.' };
}

const SERVICES = 'src/main/modules/system/services';
const ASSETS = 'src/renderer/src/assets';
const KIND_HINT = 'Mova o arquivo para a pasta do tipo dele.';
const ASSET_NAME = 'Assets se chamam <nome-em-kebab>.<extensão>.';

describe('layoutProblems', () => {
  test('[LAYOUT-BUS-U01] every file in a declared folder, with the name of its role, passes', () => {
    expect(layoutProblems(app({}))).toStrictEqual([]);
  });

  test('[LAYOUT-BUS-U02] a declared entry that does not exist is reported', () => {
    const entries = { ...ENTRIES, 'src/preload/index.ts': 'A ponte do preload.' };
    expect(layoutProblems(app({}, FOLDERS, entries))).toStrictEqual([
      S001(
        '.quality/quality.json',
        'A entrada src/preload/index.ts está declarada, mas não existe.',
        'Remova a declaração, ou crie a entrada.',
      ),
    ]);
  });

  test('[LAYOUT-BUS-U03] a declared folder without a file directly in it is reported', () => {
    const folders: Folders = {
      ...FOLDERS,
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules': { role: 'kernel', description: 'Uma pasta só com pastas.' },
    };
    const hint = 'Remova a declaração, ou crie o arquivo que mora ali.';
    expect(layoutProblems(app({}, folders))).toStrictEqual([
      S001(
        '.quality/quality.json',
        'A pasta main/modules/*/handlers está declarada, mas não existe arquivo nela.',
        hint,
      ),
      S001(
        '.quality/quality.json',
        'A pasta main/modules está declarada, mas não existe arquivo nela.',
        hint,
      ),
    ]);
  });

  test('[LAYOUT-BUS-U04] a file outside the declared folders is reported with its folder', () => {
    expect(layoutProblems(app({ 'src/main/stray/x.ts': '' }))).toStrictEqual([
      S001(
        'src/main/stray/x.ts',
        'A pasta src/main/stray não está declarada em .quality/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
    ]);
  });

  test('[LAYOUT-BUS-U05] code in the assets, and anything but code elsewhere, is reported', () => {
    const project = app({
      [`${ASSETS}/theme.ts`]: '',
      [`${SERVICES}/notes.md`]: '',
      [`${SERVICES}/types.d.ts`]: '',
    });
    expect(layoutProblems(project)).toStrictEqual([
      S001(
        `${SERVICES}/notes.md`,
        'A pasta main/modules/*/services (service) só guarda código.',
        KIND_HINT,
      ),
      S001(
        `${SERVICES}/types.d.ts`,
        'A pasta main/modules/*/services (service) só guarda código.',
        KIND_HINT,
      ),
      renamed(`${SERVICES}/types.d.ts`, ASSET_NAME),
      S001(`${ASSETS}/theme.ts`, 'Uma pasta de assets não guarda código.', KIND_HINT),
    ]);
  });

  test('[LAYOUT-BUS-U06] a declared entry is free of the folder and name rules', () => {
    const entries = { ...ENTRIES, [`${ASSETS}/Entry.ts`]: 'Uma entrada no meio dos assets.' };
    expect(layoutProblems(app({ [`${ASSETS}/Entry.ts`]: '' }, FOLDERS, entries))).toStrictEqual([]);
  });

  test('[LAYOUT-BUS-U07] the first folder outside kebab-case is reported', () => {
    const project = app({
      'src/main/modules/MyModule/services/versions.service.ts': '',
      'src/Main/Stray/x.ts': '',
    });
    const hint = 'Renomeie a pasta em kebab-case (letras minúsculas, dígitos e hífens).';
    expect(layoutProblems(project)).toStrictEqual([
      S001(
        'src/Main/Stray/x.ts',
        'A pasta src/Main/Stray não está declarada em .quality/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
      {
        code: 'VERBO-S002',
        location: 'src/Main/Stray/x.ts',
        message: 'A pasta "Main" não está em kebab-case.',
        hint,
      },
      {
        code: 'VERBO-S002',
        location: 'src/main/modules/MyModule/services/versions.service.ts',
        message: 'A pasta "MyModule" não está em kebab-case.',
        hint,
      },
    ]);
  });

  test('[LAYOUT-BUS-U08] a spec not named <target>.<category>.<level>.spec.ts is reported', () => {
    const project = app({
      [`${SERVICES}/versions.spec.ts`]: '',
      [`${SERVICES}/versions.service.unit.spec.ts`]: '',
      [`${SERVICES}/Versions.service.business.unit.spec.ts`]: '',
      [`${SERVICES}/versions.service.business.unit.spec.tsx`]: '',
      [`${SERVICES}/versions.service.validation.unit.spec.ts`]: '',
      [`${SERVICES}/versions.service.contract.e2e.spec.ts`]: '',
      [`${SERVICES}/versions.service.browser.unit.spec.tsx`]: '',
      [`${SERVICES}/versions.service.business.unit.spec.ts.old.spec.ts`]: '',
    });
    const spec = (name: string) => ({
      code: 'VERBO-S002',
      location: `${SERVICES}/${name}`,
      message: 'O nome da spec não segue <alvo>.<categoria>.<nível>.spec.ts.',
      hint: 'Renomeie a spec com o nome do arquivo que ela testa.',
    });
    expect(layoutProblems(project)).toStrictEqual([
      spec('Versions.service.business.unit.spec.ts'),
      spec('versions.service.business.unit.spec.ts.old.spec.ts'),
      spec('versions.service.unit.spec.ts'),
      spec('versions.spec.ts'),
    ]);
  });

  test('[LAYOUT-BUS-U09] a role without suffix wants <kebab>.ts', () => {
    const project = app({
      'src/shared/kernel/Result.ts': '',
      'src/shared/kernel/view.tsx': '',
      'src/shared/kernel/my.thing.ts': '',
      'src/shared/kernel/kernel.ts': '',
    });
    const message = 'Arquivos desta pasta se chamam <nome-em-kebab>.ts.';
    expect(layoutProblems(project)).toStrictEqual([
      renamed('src/shared/kernel/Result.ts', message),
      renamed('src/shared/kernel/my.thing.ts', message),
      renamed('src/shared/kernel/view.tsx', message),
    ]);
  });

  test('[LAYOUT-BUS-U10] a role with suffix wants <kebab><suffix>', () => {
    const project = app({
      [`${SERVICES}/versions.ts`]: '',
      [`${SERVICES}/Notes.service.ts`]: '',
      [`${SERVICES}/my_notes.service.ts`]: '',
      [`${SERVICES}/system.ts`]: '',
    });
    const message = 'Arquivos desta pasta se chamam <nome-em-kebab>.service.ts.';
    expect(layoutProblems(project)).toStrictEqual([
      renamed(`${SERVICES}/Notes.service.ts`, message),
      renamed(`${SERVICES}/my_notes.service.ts`, message),
      renamed(`${SERVICES}/system.ts`, message),
      renamed(`${SERVICES}/versions.ts`, message),
    ]);
  });

  test('[LAYOUT-BUS-U11] the provider is named after its folder', () => {
    const folders: Folders = {
      ...FOLDERS,
      'main/providers': { role: 'provider', description: 'Uma pasta de provider sem *.' },
    };
    const project = app(
      {
        'src/main/shared/providers/runtime/clock.provider.ts': '',
        'src/main/providers/clock.provider.ts': '',
      },
      folders,
    );
    expect(layoutProblems(project)).toStrictEqual([
      renamed('src/main/providers/clock.provider.ts', 'O provider da pasta se chama .provider.ts.'),
      renamed(
        'src/main/shared/providers/runtime/clock.provider.ts',
        'O provider da pasta se chama runtime.provider.ts.',
      ),
    ]);
  });

  test('[LAYOUT-BUS-U12] a hook starts with use-', () => {
    const hooks = 'src/renderer/src/modules/system/hooks';
    const project = app({
      [`${hooks}/versions.hook.ts`]: '',
      [`${hooks}/use-notes.ts`]: '',
    });
    expect(layoutProblems(project)).toStrictEqual([
      renamed(`${hooks}/use-notes.ts`, 'Arquivos desta pasta se chamam <nome-em-kebab>.hook.ts.'),
      renamed(`${hooks}/versions.hook.ts`, 'Hooks se chamam use-<nome>.hook.ts.'),
    ]);
  });

  test('[LAYOUT-BUS-U13] an asset is named <kebab>.<extension>', () => {
    const project = app({
      [`${ASSETS}/Logo.svg`]: '',
      [`${ASSETS}/main.min.css`]: '',
      [`${ASSETS}/noext`]: '',
      [`${ASSETS}/logo-2.png`]: '',
    });
    expect(layoutProblems(project)).toStrictEqual([
      renamed(`${ASSETS}/Logo.svg`, ASSET_NAME),
      renamed(`${ASSETS}/main.min.css`, ASSET_NAME),
      renamed(`${ASSETS}/noext`, ASSET_NAME),
    ]);
  });

  test('[LAYOUT-BUS-U14] a name that repeats the module of the folder is reported', () => {
    const project = app({
      [`${SERVICES}/system.service.ts`]: '',
      [`${SERVICES}/system-notes.service.ts`]: '',
      [`${SERVICES}/notes-system.service.ts`]: '',
      [`${SERVICES}/systemic.service.ts`]: '',
      [`${SERVICES}/sub-system-x.service.ts`]: '',
      [`${SERVICES}/ecosystem.service.ts`]: '',
    });
    const repeated = (name: string) => ({
      code: 'VERBO-S002',
      location: `${SERVICES}/${name}`,
      message: 'O nome do arquivo repete a pasta "system".',
      hint: 'Tire o nome da pasta do nome do arquivo (a pasta já diz).',
    });
    expect(layoutProblems(project)).toStrictEqual([
      repeated('notes-system.service.ts'),
      repeated('system-notes.service.ts'),
      repeated('system.service.ts'),
    ]);
  });

  test('[LAYOUT-BUS-U15] entries, declarations and then each file, rule by rule', () => {
    const entries = { ...ENTRIES, 'src/preload/index.ts': 'A ponte do preload.' };
    const folders: Folders = {
      ...FOLDERS,
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
    };
    const project = app(
      { [`${ASSETS}/Theme.ts`]: '', 'src/main/modules/My/services/Bad.service.ts': '' },
      folders,
      entries,
    );
    expect(layoutProblems(project)).toStrictEqual([
      S001(
        '.quality/quality.json',
        'A entrada src/preload/index.ts está declarada, mas não existe.',
        'Remova a declaração, ou crie a entrada.',
      ),
      S001(
        '.quality/quality.json',
        'A pasta main/modules/*/handlers está declarada, mas não existe arquivo nela.',
        'Remova a declaração, ou crie o arquivo que mora ali.',
      ),
      {
        code: 'VERBO-S002',
        location: 'src/main/modules/My/services/Bad.service.ts',
        message: 'A pasta "My" não está em kebab-case.',
        hint: 'Renomeie a pasta em kebab-case (letras minúsculas, dígitos e hífens).',
      },
      renamed(
        'src/main/modules/My/services/Bad.service.ts',
        'Arquivos desta pasta se chamam <nome-em-kebab>.service.ts.',
      ),
      S001(`${ASSETS}/Theme.ts`, 'Uma pasta de assets não guarda código.', KIND_HINT),
      renamed(`${ASSETS}/Theme.ts`, 'Arquivos desta pasta se chamam <nome-em-kebab>.ts.'),
    ]);
  });

  test('[LAYOUT-BUS-U16] the tokens folder, like the assets, keeps its CSS and refuses code', () => {
    const tokens = 'src/renderer/src/design-system';
    const project = app({ [`${tokens}/theme.ts`]: '', [`${tokens}/fonts.css`]: '' });
    expect(layoutProblems(project)).toStrictEqual([
      S001(`${tokens}/theme.ts`, 'Uma pasta de assets não guarda código.', KIND_HINT),
    ]);
  });
});
