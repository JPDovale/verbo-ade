import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { readManifest } from './manifest.js';

let root = '';

const VALID = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'main/modules/*/handlers': { role: 'handler', description: 'A entrada de cada operação.' },
    },
    packages: {
      shared: ['zod'],
      main: ['electron'],
      preload: [],
      renderer: ['react', 'react-dom'],
      primitives: ['@radix-ui/react-dialog'],
    },
  },
  tools: { quality: { folders: { 'src/shared': 'O que todos os gates usam.' } } },
};

function writeManifest(content: string): void {
  mkdirSync(join(root, '.quality'), { recursive: true });
  writeFileSync(join(root, '.quality/quality.json'), content);
}

function writeJson(value: unknown): void {
  writeManifest(JSON.stringify(value));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'verbo-manifest-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('readManifest', () => {
  test('[MANIFE-BUS-U01] a valid manifest is read as it is', () => {
    writeJson(VALID);
    expect(readManifest(root)).toStrictEqual(VALID);
  });

  test('[MANIFE-BUS-U02] a manifest that is not an object is refused at the root', () => {
    writeJson([]);
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: (raiz): Invalid input: expected object, received array',
    );
  });

  test('[MANIFE-BUS-U03] a short description is refused with its path', () => {
    writeJson({
      ...VALID,
      app: { ...VALID.app, entries: { 'src/main/index.ts': 'Curta.' } },
    });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: app.entries.src/main/index.ts: Uma frase dizendo o que mora ali.',
    );
  });

  test('[MANIFE-BUS-U04] a description of ten characters is enough, of nine is not', () => {
    writeJson({ ...VALID, tools: { quality: { folders: { a: '1234567890', b: '123456789' } } } });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: tools.quality.folders.b: Uma frase dizendo o que mora ali.',
    );
  });

  test('[MANIFE-BUS-U05] every issue is listed, separated by semicolons', () => {
    writeJson({
      ...VALID,
      version: 2,
      app: {
        ...VALID.app,
        folders: { x: { role: 'manager', description: 'Uma pasta qualquer.' } },
      },
    });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: version: Invalid input: expected 1; app.folders.x.role: Invalid option: expected one of "kernel"|"schema"|"contract"|"bridge"|"ipc"|"config"|"provider"|"adapter"|"mock"|"repository"|"port"|"handler"|"service"|"view"|"component"|"hook"|"primitive"|"pattern"|"tokens"|"asset"|"catalog"|"reducer"',
    );
  });

  test('[MANIFE-BUS-U06] unknown keys are refused', () => {
    writeJson({ ...VALID, extra: true });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: (raiz): Unrecognized key: "extra"',
    );
  });

  test('[MANIFE-BUS-U07] a missing package list is refused', () => {
    writeJson({
      ...VALID,
      app: { ...VALID.app, packages: { shared: [], main: [], preload: [] } },
    });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: app.packages.renderer: Invalid input: expected array, received undefined',
    );
  });

  test('[MANIFE-BUS-U10] the list of UI libraries is required, and holds package names', () => {
    const { shared, main, preload, renderer } = VALID.app.packages;
    const rest = { shared, main, preload, renderer };
    writeJson({ ...VALID, app: { ...VALID.app, packages: rest } });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: app.packages.primitives: Invalid input: expected array, received undefined',
    );
    writeJson({ ...VALID, app: { ...VALID.app, packages: { ...rest, primitives: [1] } } });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: app.packages.primitives.0: Invalid input: expected string, received number',
    );
  });

  test('[MANIFE-BUS-U08] a manifest that is not JSON cannot be read', () => {
    writeManifest('{ version: 1 ');
    expect(() => readManifest(root)).toThrow('JSON');
  });

  test('[MANIFE-BUS-U09] a project without a manifest cannot be read', () => {
    expect(() => readManifest(root)).toThrow('ENOENT');
  });

  test('[MANIFE-BUS-U11] the server package list is optional, and holds package names', () => {
    const server = { ...VALID.app.packages, server: ['ws'] };
    writeJson({ ...VALID, app: { ...VALID.app, packages: server } });
    expect(readManifest(root)).toStrictEqual({
      ...VALID,
      app: { ...VALID.app, packages: server },
    });
    writeJson({ ...VALID, app: { ...VALID.app, packages: { ...server, server: [1] } } });
    expect(() => readManifest(root)).toThrow(
      '.quality/quality.json inválido: app.packages.server.0: Invalid input: expected string, received number',
    );
  });
});
