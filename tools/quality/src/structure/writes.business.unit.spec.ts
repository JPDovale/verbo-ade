import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { writeProblems } from './writes.js';

const ADAPTER = 'src/server/shared/providers/documents/adapters/fs.adapter.ts';
const SERVICE = 'src/server/modules/chats/services/save.service.ts';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/server/index.ts': 'A montagem do servidor.' },
    folders: {
      'server/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'server/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'server/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    writers: { [ADAPTER]: 'Grava os documentos das pastas.' },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>, manifest = MANIFEST): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-writes-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, manifest);
}

const OUTSIDE_HINT =
  'Arquivo se grava pelo provider de documentos (ou pelo de segredos), que troca o arquivo inteiro de uma vez. Um adapter que precisa gravar fora da raiz dele entra em app.writers no manifesto, com o motivo.';
const ATOMIC_HINT =
  "Grave um temporário novo ao lado (`flag: 'wx'`), forçado ao disco, e renomeie por cima: quem lê vê o antigo ou o novo, nunca a metade.";

function S024(location: string, message: string, hint: string) {
  return { code: 'VERBO-S024', location, message, hint };
}

describe('writeProblems', () => {
  test('[WRITES-BUS-U01] outside app.writers, each import of a write and each use through the module is reported', () => {
    const project = app({
      [ADAPTER]: 'export {};\n',
      [SERVICE]: [
        "import { readFileSync, writeFileSync as put } from 'node:fs';",
        "import * as fs from 'node:fs/promises';",
        "put('a', readFileSync('b'));",
        "await fs.appendFile('a', 'b');",
        '',
      ].join('\n'),
    });
    expect(writeProblems(project)).toStrictEqual([
      S024(
        `${SERVICE}:1`,
        'O arquivo grava no disco (writeFileSync) sem estar em app.writers.',
        OUTSIDE_HINT,
      ),
      S024(
        `${SERVICE}:4`,
        'O arquivo grava no disco (appendFile) sem estar em app.writers.',
        OUTSIDE_HINT,
      ),
    ]);
  });

  test('[WRITES-BUS-U02] in a writer, a whole write goes only to a new temporary (flag wx)', () => {
    const project = app({
      [ADAPTER]: [
        "import { renameSync, writeFileSync } from 'node:fs';",
        "writeFileSync('a.tmp', 'x', { flag: 'wx', flush: true });",
        "renameSync('a.tmp', 'a');",
        "writeFileSync('b', 'x');",
        "writeFileSync('c', 'x', { flag: 'w' });",
        '',
      ].join('\n'),
    });
    expect(writeProblems(project)).toStrictEqual([
      S024(
        `${ADAPTER}:4`,
        "writeFileSync grava por cima do arquivo, sem o temporário novo (flag 'wx').",
        ATOMIC_HINT,
      ),
      S024(
        `${ADAPTER}:5`,
        "writeFileSync grava por cima do arquivo, sem o temporário novo (flag 'wx').",
        ATOMIC_HINT,
      ),
    ]);
  });

  test('[WRITES-BUS-U03] a writer declared without its file is reported in the manifest', () => {
    const project = app({ [SERVICE]: 'export {};\n' });
    expect(writeProblems(project)).toStrictEqual([
      S024(
        '.quality/quality.json',
        `${ADAPTER} está em app.writers, mas não é um arquivo de código do app.`,
        'Remova a declaração, ou corrija o caminho.',
      ),
    ]);
  });

  test('[WRITES-BUS-U04] reading, type imports and other modules write nothing', () => {
    const project = app({
      [ADAPTER]: 'export {};\n',
      [SERVICE]: [
        "import type { WriteStream } from 'node:fs';",
        "import { existsSync, readFileSync } from 'node:fs';",
        "import { writeFile } from './local';",
        "const ok = existsSync('a') && readFileSync('a');",
        '',
      ].join('\n'),
    });
    expect(writeProblems(project)).toStrictEqual([]);
  });
});
