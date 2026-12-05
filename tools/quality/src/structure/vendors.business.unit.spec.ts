import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { vendorProblems } from './vendors.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/server/index.ts': 'A montagem do servidor.' },
    folders: {
      'server/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'server/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'server/shared/providers/*/mocks': { role: 'mock', description: 'Os dublês das specs.' },
      'server/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'renderer/src/design-system/primitives': { role: 'primitive', description: 'As peças.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
    vendors: ['claude-code', 'codex', 'github'],
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>, manifest = MANIFEST): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-vendors-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, manifest);
}

const LITERAL_HINT =
  'Só o adapter do fornecedor (e a montagem, que o escolhe) sabe dele: o resto do app lê o que o adapter declara pelo contrato (o id, o nome, o que ele oferece). A marca visual mora numa primitive.';
const FOLDER_HINT =
  'Nomeie o provider ou o módulo pela capacidade (o harness, os containers, a hospedagem do código), com o fornecedor só no nome do adapter.';

function S021(location: string, message: string, hint: string) {
  return { code: 'VERBO-S021', location, message, hint };
}

const SERVICE = 'src/server/modules/chats/services/pick.service.ts';

describe('vendorProblems', () => {
  test('[VENDOR-BUS-U01] a vendor written as text or as a key outside its adapter is reported at its line', () => {
    const project = app({
      [SERVICE]: [
        "const a = provider === 'codex';",
        "type P = 'claude-code' | 'other';",
        'const b = { codex: 1, other: 2 };',
        'const c = { [codex]: 1 };',
        "const d = 'codexes';",
        '',
      ].join('\n'),
    });
    expect(vendorProblems(project)).toStrictEqual([
      S021(`${SERVICE}:1`, 'O fornecedor codex aparece fora do adapter dele.', LITERAL_HINT),
      S021(`${SERVICE}:2`, 'O fornecedor claude-code aparece fora do adapter dele.', LITERAL_HINT),
      S021(`${SERVICE}:3`, 'O fornecedor codex aparece fora do adapter dele.', LITERAL_HINT),
    ]);
  });

  test('[VENDOR-BUS-U02] the adapter, its mocks, the assembly and the primitives name vendors freely', () => {
    const project = app({
      'src/server/index.ts': "const a = 'codex';\n",
      'src/server/shared/providers/harness/harness.provider.ts':
        'export abstract class HarnessProvider {}\n',
      'src/server/shared/providers/harness/adapters/codex.adapter.ts': "const id = 'codex';\n",
      'src/server/shared/providers/harness/mocks/fixed.mock.ts': "const id = 'claude-code';\n",
      'src/renderer/src/design-system/primitives/brand.primitive.tsx':
        "const logos = { 'claude-code': 1, codex: 2 };\n",
    });
    expect(vendorProblems(project)).toStrictEqual([]);
  });

  test('[VENDOR-BUS-U03] a provider or a module named after a vendor is reported once, by its folder', () => {
    const project = app({
      'src/server/shared/providers/github/github.provider.ts':
        'export abstract class GithubProvider {}\n',
      'src/server/shared/providers/github/adapters/cli.adapter.ts': 'export {};\n',
      'src/server/modules/github/services/push.service.ts': 'export {};\n',
      'src/server/modules/github/services/login.service.ts': 'export {};\n',
    });
    expect(vendorProblems(project)).toStrictEqual([
      S021(
        'src/server/modules/github',
        'A pasta leva o nome de um fornecedor (github).',
        FOLDER_HINT,
      ),
      S021(
        'src/server/shared/providers/github',
        'A pasta leva o nome de um fornecedor (github).',
        FOLDER_HINT,
      ),
    ]);
  });

  test('[VENDOR-BUS-U04] without vendors in the manifest there is nothing to check', () => {
    const { vendors: _vendors, ...rest } = MANIFEST.app;
    const project = app({ [SERVICE]: "const a = 'codex';\n" }, { ...MANIFEST, app: rest });
    expect(vendorProblems(project)).toStrictEqual([]);
  });
});
