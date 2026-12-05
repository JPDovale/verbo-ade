import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { roleImportProblems } from './roles.js';

const SERVICE = 'src/main/modules/notes/services/notes.service.ts';
const ADAPTER = 'src/main/shared/providers/fs/adapters/node-fs.adapter.ts';
const MOCK = 'src/main/shared/providers/fs/mocks/fs.mock.ts';
const REPOSITORY = 'src/main/modules/notes/repositories/notes.repository.ts';
const ASSET = 'src/renderer/src/assets/theme.ts';
const PRIMITIVE = 'src/renderer/src/design-system/primitives/button.primitive.tsx';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {},
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O núcleo comum.' },
      'shared/contracts': { role: 'contract', description: 'Os contratos do IPC.' },
      'shared/schemas': { role: 'schema', description: 'Os formatos dos dados.' },
      'main/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'main/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'main/shared/providers/*/mocks': { role: 'mock', description: 'Os dublês dos providers.' },
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'main/modules/*/repositories': { role: 'repository', description: 'Os dados persistidos.' },
      'renderer/src/assets': { role: 'asset', description: 'Estilos e imagens.' },
      'renderer/src/design-system/primitives': { role: 'primitive', description: 'As primitives.' },
      'renderer/src/design-system/patterns': { role: 'pattern', description: 'Os patterns.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

/** Arquivos que só existem para serem importados. */
const BASE: Readonly<Record<string, string>> = {
  'src/shared/kernel/result.ts': 'export const ok = 1;\n',
  'src/shared/contracts/notes.contract.ts': 'export const notes = 1;\n',
  'src/main/shared/providers/fs/fs.provider.ts': 'export abstract class FsProvider {}\n',
  'src/main/shared/providers/clock/clock.provider.ts': 'export abstract class ClockProvider {}\n',
  'src/main/modules/notes/handlers/notes.handler.ts': 'export class NotesHandler {}\n',
  'src/main/loose.ts': 'export const loose = 1;\n',
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function appOf(
  files: Readonly<Record<string, string>>,
  entries: Readonly<Record<string, string>> = {},
): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-roles-'));
  roots.push(root);
  Object.entries({ ...BASE, ...files }).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, { ...MANIFEST, app: { ...MANIFEST.app, entries } });
}

function refused(location: string, message: string, hint: string) {
  return { code: 'VERBO-S006', location, message, hint };
}

const SERVICE_HINT =
  'service importa só: provider, repository, service, port, schema, kernel, contract.';
const FOREIGN_HINT = 'Um adapter (ou mock) implementa só o provider da própria pasta.';

describe('roleImportProblems', () => {
  test('[ROLIMP-BUS-U01] a service importing the roles below it, packages and missing files is fine', () => {
    const project = appOf({
      [SERVICE]: [
        "import { FsProvider } from '../../../shared/providers/fs/fs.provider.js';",
        "import { ClockProvider } from '../../../shared/providers/clock/clock.provider';",
        "import { ok } from '../../../../shared/kernel/result';",
        "import { notes } from '../../../../shared/contracts/notes.contract';",
        "import { z } from 'zod';",
        "import { gone } from './gone';",
        '',
      ].join('\n'),
    });
    expect(roleImportProblems(project)).toStrictEqual([]);
  });

  test('[ROLIMP-BUS-U02] a service importing a handler is refused, type imports included', () => {
    const project = appOf({
      [SERVICE]: [
        "import { ok } from '../../../../shared/kernel/result';",
        "import type { NotesHandler } from '../handlers/notes.handler';",
        '',
      ].join('\n'),
    });
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${SERVICE}:2`,
        'service não importa handler (src/main/modules/notes/handlers/notes.handler.ts).',
        SERVICE_HINT,
      ),
    ]);
  });

  test('[ROLIMP-BUS-U03] a file outside the declared folders is refused', () => {
    const project = appOf({ [SERVICE]: "import { loose } from '../../../loose';\n" });
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${SERVICE}:1`,
        'service não importa um arquivo fora das pastas declaradas (src/main/loose.ts).',
        SERVICE_HINT,
      ),
    ]);
  });

  test('[ROLIMP-BUS-U04] an entry is refused even inside a folder of an allowed role', () => {
    const project = appOf(
      {
        'src/shared/kernel/index.ts': 'export const k = 1;\n',
        [SERVICE]: "import { k } from '../../../../shared/kernel/index';\n",
      },
      { 'src/shared/kernel/index.ts': 'Uma entrada dentro do kernel.' },
    );
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${SERVICE}:1`,
        'service não importa uma entrada (src/shared/kernel/index.ts).',
        SERVICE_HINT,
      ),
    ]);
  });

  test('[ROLIMP-BUS-U05] an adapter and a mock import the provider of their own folder', () => {
    const project = appOf({
      [ADAPTER]: [
        "import { FsProvider } from '../fs.provider';",
        "import { ok } from '../../../../../shared/kernel/result';",
        "import { readFile } from 'node:fs';",
        '',
      ].join('\n'),
      [MOCK]: "import { FsProvider } from '../fs.provider';\n",
    });
    expect(roleImportProblems(project)).toStrictEqual([]);
  });

  test('[ROLIMP-BUS-U06] an adapter or a mock importing another provider is refused', () => {
    const project = appOf({
      [ADAPTER]: "\nimport { ClockProvider } from '../../clock/clock.provider';\n",
      [MOCK]: "import { ClockProvider } from '../../clock/clock.provider';\n",
    });
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${ADAPTER}:2`,
        'adapter não importa provider (src/main/shared/providers/clock/clock.provider.ts).',
        FOREIGN_HINT,
      ),
      refused(
        `${MOCK}:1`,
        'mock não importa provider (src/main/shared/providers/clock/clock.provider.ts).',
        FOREIGN_HINT,
      ),
    ]);
  });

  test('[ROLIMP-BUS-U07] a role that imports nothing says so in the hint', () => {
    const project = appOf({
      [ASSET]: "import { other } from './other';\n",
      'src/renderer/src/assets/other.ts': 'export const other = 1;\n',
    });
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${ASSET}:1`,
        'asset não importa asset (src/renderer/src/assets/other.ts).',
        'asset importa só: nada.',
      ),
    ]);
  });

  test('[ROLIMP-BUS-U08] entries, specs and files outside the declared folders are not checked', () => {
    const project = appOf(
      {
        'src/main/modules/notes/services/main.ts': "import '../handlers/notes.handler';\n",
        'src/main/modules/notes/services/notes.service.spec.ts':
          "import '../handlers/notes.handler';\n",
        'src/main/other.ts': "import './modules/notes/handlers/notes.handler';\n",
      },
      { 'src/main/modules/notes/services/main.ts': 'Uma entrada dentro dos services.' },
    );
    expect(roleImportProblems(project)).toStrictEqual([]);
  });

  test('[ROLIMP-BUS-U09] a service imports repositories and schemas, a repository imports providers and schemas', () => {
    const project = appOf({
      'src/shared/schemas/note.schema.ts': 'export const note = 1;\n',
      [SERVICE]: [
        "import { NotesRepository } from '../repositories/notes.repository';",
        "import { note } from '../../../../shared/schemas/note.schema';",
        '',
      ].join('\n'),
      [REPOSITORY]: [
        "import { FsProvider } from '../../../shared/providers/fs/fs.provider';",
        "import { note } from '../../../../shared/schemas/note.schema';",
        "import { notes } from '../../../../shared/contracts/notes.contract';",
        '',
      ].join('\n'),
    });
    expect(roleImportProblems(project)).toStrictEqual([]);
  });

  test('[ROLIMP-BUS-U10] a repository importing a service is refused', () => {
    const project = appOf({
      [SERVICE]: 'export class NotesService {}\n',
      [REPOSITORY]: "import { NotesService } from '../services/notes.service';\n",
    });
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${REPOSITORY}:1`,
        'repository não importa service (src/main/modules/notes/services/notes.service.ts).',
        'repository importa só: provider, schema, kernel, contract.',
      ),
    ]);
  });

  test('[ROLIMP-BUS-U11] a primitive imports other primitives and assets, but not a pattern', () => {
    const project = appOf({
      'src/renderer/src/design-system/primitives/icon.primitive.tsx':
        'export function Icon() { return null; }\n',
      'src/renderer/src/design-system/patterns/hero.pattern.tsx':
        'export function Hero() { return null; }\n',
      [ASSET]: 'export const theme = 1;\n',
      [PRIMITIVE]: [
        "import { Icon } from './icon.primitive';",
        "import { theme } from '../../assets/theme';",
        "import { Hero } from '../patterns/hero.pattern';",
        '',
      ].join('\n'),
    });
    expect(roleImportProblems(project)).toStrictEqual([
      refused(
        `${PRIMITIVE}:3`,
        'primitive não importa pattern (src/renderer/src/design-system/patterns/hero.pattern.tsx).',
        'primitive importa só: primitive, asset.',
      ),
    ]);
  });
});
