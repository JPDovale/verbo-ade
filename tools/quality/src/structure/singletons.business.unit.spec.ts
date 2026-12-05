import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { singletonProblems } from './singletons.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {
      'src/server/index.ts': 'A montagem do servidor.',
      'src/server/assembly/chats.ts': 'A fábrica dos chats.',
      'src/server/assembly/tests.ts': 'A fábrica dos testes.',
    },
    folders: {
      'server/modules/*/repositories': { role: 'repository', description: 'Os dados.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Um repository com estado (um campo) e um sem (só o que o construtor recebe). */
const REPOSITORIES = {
  'src/server/modules/chats/repositories/turns.repository.ts':
    'export class TurnsRepository {\n  private readonly open = new Map<string, number>();\n}\n',
  'src/server/modules/chats/repositories/links.repository.ts':
    'export class LinksRepository {\n  constructor(private readonly folder: string) {}\n}\n',
};

const TURNS = "import { TurnsRepository } from '../modules/chats/repositories/turns.repository';";
const CHATS = 'src/server/assembly/chats.ts';
const TESTS = 'src/server/assembly/tests.ts';
const INDEX = 'src/server/index.ts';

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-singletons-'));
  roots.push(root);
  Object.entries({ ...REPOSITORIES, ...files }).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

function S031(location: string, message: string, hint: string) {
  return { code: 'VERBO-S031', location, message, hint };
}

const TWICE_HINT =
  'Crie-o uma vez só, na fábrica do módulo dele, e passe a mesma instância a quem precisa (pelas exportações da fábrica).';

describe('singletonProblems', () => {
  test('[SINGLE-BUS-U01] a stateful repository created once, in its module factory called once, passes', () => {
    const project = app({
      [CHATS]: `${TURNS}\nexport function chats() {\n  return new TurnsRepository();\n}\n`,
      [INDEX]: "import { chats } from './assembly/chats';\nchats();\n",
    });
    expect(singletonProblems(project)).toStrictEqual([]);
  });

  test('[SINGLE-BUS-U02] a stateful repository created twice is reported at both, and the one outside its factory too', () => {
    const project = app({
      [CHATS]: `${TURNS}\nexport function chats() {\n  return new TurnsRepository();\n}\n`,
      [TESTS]: `${TURNS}\nexport function tests() {\n  return new TurnsRepository();\n}\n`,
      [INDEX]: [
        "import { chats } from './assembly/chats';",
        "import { tests } from './assembly/tests';",
        'chats();',
        'tests();',
        '',
      ].join('\n'),
    });
    expect(singletonProblems(project)).toStrictEqual([
      S031(
        `${CHATS}:3`,
        `O TurnsRepository guarda estado na memória e é criado mais de uma vez na montagem (também em ${TESTS}:3).`,
        TWICE_HINT,
      ),
      S031(
        `${TESTS}:3`,
        `O TurnsRepository guarda estado na memória e é criado mais de uma vez na montagem (também em ${CHATS}:3).`,
        TWICE_HINT,
      ),
      S031(
        `${TESTS}:3`,
        'O TurnsRepository (do módulo chats) é criado fora da fábrica do módulo.',
        `Crie-o em ${CHATS}; os outros módulos o recebem pelas exportações da fábrica.`,
      ),
    ]);
  });

  test('[SINGLE-BUS-U03] a stateful repository created in a function without a name is reported', () => {
    const project = app({
      [CHATS]: `${TURNS}\nexport function chats() {\n  return [1].map(() => new TurnsRepository());\n}\n`,
    });
    expect(singletonProblems(project)).toStrictEqual([
      S031(
        `${CHATS}:3`,
        'O TurnsRepository é criado numa função sem nome: pode nascer mais de uma vez.',
        'Crie-o direto na fábrica do módulo, uma vez só.',
      ),
    ]);
  });

  test('[SINGLE-BUS-U04] the factory of a stateful repository called twice in the assembly is reported', () => {
    const project = app({
      [CHATS]: `${TURNS}\nexport function chats() {\n  return new TurnsRepository();\n}\n`,
      [INDEX]: "import { chats } from './assembly/chats';\nchats();\nchats();\n",
    });
    expect(singletonProblems(project)).toStrictEqual([
      S031(
        `${CHATS}:3`,
        'A função chats, que cria o TurnsRepository, é chamada 2 vezes na montagem.',
        'A fábrica de um repository com estado roda uma vez só: chame-a uma vez e reparta o que ela devolve.',
      ),
    ]);
  });

  test('[SINGLE-BUS-U05] a repository without state can be created anywhere, as many times as needed', () => {
    const project = app({
      [INDEX]: [
        "import { LinksRepository } from './modules/chats/repositories/links.repository';",
        "const a = new LinksRepository('a');",
        "const b = new LinksRepository('b');",
        '',
      ].join('\n'),
    });
    expect(singletonProblems(project)).toStrictEqual([]);
  });
});
