import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { ROLES } from '../shared/roles.js';
import {
  isRoleCode,
  loadApp,
  matchFolder,
  roleOf,
  roleSources,
  type AppFile,
  type AppProject,
} from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso do módulo.' },
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC do módulo.' },
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'renderer/src/assets': { role: 'asset', description: 'Estilos e imagens do renderer.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>, manifest: Manifest = MANIFEST): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'imago-project-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, manifest);
}

const SERVICE = 'src/main/modules/system/services/versions.service.ts';

const SERVICE_FILE: AppFile = {
  path: SERVICE,
  inner: 'main/modules/system/services/versions.service.ts',
  zone: 'main',
  entry: false,
  spec: false,
  code: true,
  folder: { pattern: 'main/modules/*/services', role: 'service', wildcard: 'system' },
};

describe('matchFolder', () => {
  test('[PROJEC-BUS-U01] a pattern with * gives what the * matched', () => {
    expect(matchFolder('main/modules/*/services', 'main/modules/system/services')).toBe('system');
  });

  test('[PROJEC-BUS-U02] a pattern without * gives undefined when the folder is the same', () => {
    expect(matchFolder('shared/kernel', 'shared/kernel')).toBeUndefined();
  });

  test('[PROJEC-BUS-U03] a folder with another depth does not match', () => {
    expect(matchFolder('main/modules/*/services', 'main/modules/system')).toBeNull();
    expect(matchFolder('shared/kernel', 'shared/kernel/inner')).toBeNull();
  });

  test('[PROJEC-BUS-U04] a fixed part that differs does not match', () => {
    expect(matchFolder('main/modules/*/services', 'main/modules/system/handlers')).toBeNull();
    expect(matchFolder('shared/kernel', 'shared/bridge')).toBeNull();
  });

  test('[PROJEC-BUS-U05] the * can be anywhere in the pattern', () => {
    expect(matchFolder('*/kernel', 'shared/kernel')).toBe('shared');
    expect(matchFolder('main/*', 'main/x')).toBe('x');
  });
});

describe('roleOf and isRoleCode', () => {
  test('[PROJEC-BUS-U06] the role is the one of the declared folder', () => {
    expect(roleOf(SERVICE_FILE)).toBe('service');
  });

  test('[PROJEC-BUS-U07] no file, or a file outside the declared folders, has no role', () => {
    const { folder: _folder, ...outside } = SERVICE_FILE;
    expect(roleOf(new Map<string, AppFile>().get(SERVICE))).toBeUndefined();
    expect(roleOf(outside)).toBeUndefined();
  });

  test('[PROJEC-BUS-U08] code in a declared folder, not entry nor spec, is role code', () => {
    expect(isRoleCode(SERVICE_FILE)).toBe(true);
  });

  test('[PROJEC-BUS-U09] specs, entries, non-code and undeclared files are not role code', () => {
    const { folder: _folder, ...outside } = SERVICE_FILE;
    expect(isRoleCode({ ...SERVICE_FILE, spec: true })).toBe(false);
    expect(isRoleCode({ ...SERVICE_FILE, entry: true })).toBe(false);
    expect(isRoleCode({ ...SERVICE_FILE, code: false })).toBe(false);
    expect(isRoleCode(outside)).toBe(false);
  });
});

describe('loadApp', () => {
  test('[PROJEC-BUS-U10] classifies every file of src with zone, entry, spec, code and folder', () => {
    const project = app({
      'src/main/index.ts': 'export {};\n',
      [SERVICE]: 'export class VersionsService {}\n',
      'src/main/modules/system/services/versions.service.business.unit.spec.ts': 'export {};\n',
      'src/shared/kernel/result.ts': 'export {};\n',
      'src/renderer/src/assets/main.css': 'body {}\n',
      'src/renderer/src/env.d.ts': 'export {};\n',
      'src/other/x.ts': 'export {};\n',
      'outside/y.ts': 'export {};\n',
    });
    expect(project.files).toStrictEqual([
      {
        path: 'src/main/index.ts',
        inner: 'main/index.ts',
        zone: 'main',
        entry: true,
        spec: false,
        code: true,
      },
      {
        path: 'src/main/modules/system/services/versions.service.business.unit.spec.ts',
        inner: 'main/modules/system/services/versions.service.business.unit.spec.ts',
        zone: 'main',
        entry: false,
        spec: true,
        code: true,
        folder: SERVICE_FILE.folder,
      },
      SERVICE_FILE,
      {
        path: 'src/other/x.ts',
        inner: 'other/x.ts',
        zone: undefined,
        entry: false,
        spec: false,
        code: true,
      },
      {
        path: 'src/renderer/src/assets/main.css',
        inner: 'renderer/src/assets/main.css',
        zone: 'renderer',
        entry: false,
        spec: false,
        code: false,
        folder: { pattern: 'renderer/src/assets', role: 'asset' },
      },
      {
        path: 'src/renderer/src/env.d.ts',
        inner: 'renderer/src/env.d.ts',
        zone: 'renderer',
        entry: false,
        spec: false,
        code: false,
      },
      {
        path: 'src/shared/kernel/result.ts',
        inner: 'shared/kernel/result.ts',
        zone: 'shared',
        entry: false,
        spec: false,
        code: true,
        folder: { pattern: 'shared/kernel', role: 'kernel' },
      },
    ]);
  });

  test('[PROJEC-BUS-U11] indexes the files by path and reads only the code outside the specs', () => {
    const project = app({
      'src/main/index.ts': 'export const a = 1;\n',
      [SERVICE]: 'export class VersionsService {}\n',
      'src/main/modules/system/services/versions.service.business.unit.spec.ts': 'export {};\n',
      'src/renderer/src/assets/main.css': 'body {}\n',
    });
    expect([...project.byPath.keys()]).toStrictEqual(project.files.map((file) => file.path));
    expect(project.byPath.get(SERVICE)).toStrictEqual(SERVICE_FILE);
    expect([...project.sources.keys()]).toStrictEqual(['src/main/index.ts', SERVICE]);
    expect(project.sources.get(SERVICE)?.code).toBe('export class VersionsService {}\n');
    expect(project.sources.get(SERVICE)?.path).toBe(SERVICE);
    expect(project.manifest).toBe(MANIFEST);
  });

  test('[PROJEC-BUS-U12] the first declared pattern that matches the folder wins', () => {
    const manifest: Manifest = {
      ...MANIFEST,
      app: {
        ...MANIFEST.app,
        folders: {
          'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
          'main/modules/system/services': { role: 'kernel', description: 'Uma pasta fixa.' },
          'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
        },
      },
    };
    const project = app({ [SERVICE]: 'export {};\n' }, manifest);
    expect(project.files[0]?.folder).toStrictEqual({
      pattern: 'main/modules/system/services',
      role: 'kernel',
    });
  });

  test('[PROJEC-BUS-U13] a project without src has no files', () => {
    const project = app({ 'outside/y.ts': 'export {};\n' });
    expect(project.files).toStrictEqual([]);
    expect(project.sources.size).toBe(0);
  });
});

describe('roleSources', () => {
  test('[PROJEC-BUS-U14] gives each role code file with its source and the rule of its role', () => {
    const project = app({
      'src/main/index.ts': 'export {};\n',
      [SERVICE]: 'export class VersionsService {}\n',
      'src/main/modules/system/services/versions.service.business.unit.spec.ts': 'export {};\n',
      'src/other/x.ts': 'export {};\n',
      'src/renderer/src/assets/main.css': 'body {}\n',
    });
    const found = roleSources(project);
    expect(found.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
      { file: SERVICE_FILE, rule: ROLES.service },
    ]);
    expect(found[0]?.source).toBe(project.sources.get(SERVICE));
  });

  test('[PROJEC-BUS-U15] a role code file without a read source is left out', () => {
    const project = app({ [SERVICE]: 'export class VersionsService {}\n' });
    expect(roleSources({ ...project, sources: new Map() })).toStrictEqual([]);
  });
});
