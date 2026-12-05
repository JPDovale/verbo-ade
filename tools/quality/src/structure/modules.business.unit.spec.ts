import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { moduleProblems } from './modules.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/server/index.ts': 'A montagem do servidor.' },
    folders: {
      'server/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** O manifesto com o grafo dos módulos dado. */
function graph(modules: Record<string, string[]>): Manifest {
  return { ...MANIFEST, app: { ...MANIFEST.app, modules } };
}

/** O app com os arquivos dados, segundo o manifesto dado. */
function app(files: Readonly<Record<string, string>>, manifest: Manifest): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-modules-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, manifest);
}

function S030(location: string, message: string, hint: string) {
  return { code: 'VERBO-S030', location, message, hint };
}

const QUALITY = '.quality/quality.json';
const CHATS_PORT = 'src/server/modules/chats/public.port.ts';
const TESTS_PORT = 'src/server/modules/tests/public.port.ts';
const ROOMS_PORT = 'src/server/modules/rooms/public.port.ts';
const SEND = 'src/server/modules/chats/services/send.service.ts';
const A_TYPE = 'export type A = number;\n';

describe('moduleProblems', () => {
  test('[MODULE-BUS-U01] a module outside the graph, a declared module that does not exist and an edge to no other module are reported', () => {
    const project = app(
      { [CHATS_PORT]: A_TYPE, [TESTS_PORT]: A_TYPE },
      graph({
        chats: ['chats', 'ghost'],
        gone: [],
      }),
    );
    expect(moduleProblems(project)).toStrictEqual([
      S030(
        'src/server/modules/tests',
        'O módulo tests não está no grafo dos módulos (app.modules).',
        `Declare-o em app.modules no ${QUALITY}, com os módulos que ele usa.`,
      ),
      S030(
        QUALITY,
        'O módulo gone está no grafo, mas não existe em src/server/modules/gone.',
        'Tire-o do grafo, ou crie o módulo.',
      ),
      S030(
        QUALITY,
        'A aresta chats → chats não vai a outro módulo do grafo.',
        'Cada módulo usa só outros módulos declarados em app.modules.',
      ),
      S030(
        QUALITY,
        'A aresta chats → ghost não vai a outro módulo do grafo.',
        'Cada módulo usa só outros módulos declarados em app.modules.',
      ),
    ]);
  });

  test('[MODULE-BUS-U02] a cycle in the graph is reported once, as the path back to its start', () => {
    const project = app(
      {
        'src/server/modules/a/public.port.ts':
          "import type { B } from '../b/public.port';\nexport type A = B;\n",
        'src/server/modules/b/public.port.ts':
          "import type { A } from '../a/public.port';\nexport type B = A;\n",
      },
      graph({ a: ['b'], b: ['a'] }),
    );
    expect(moduleProblems(project)).toStrictEqual([
      S030(
        QUALITY,
        'Ciclo no grafo dos módulos: a → b → a.',
        'O grafo dos módulos não tem ciclo: o que os dois usam desce para um módulo que nenhum deles alcança de volta.',
      ),
    ]);
  });

  test('[MODULE-BUS-U03] a module reaches another only through its port and a declared edge, reported at the line', () => {
    const project = app(
      {
        [TESTS_PORT]: 'export type Wait = number;\n',
        'src/server/modules/tests/services/wait.service.ts': 'export class WaitService {}\n',
        [ROOMS_PORT]: 'export type Room = string;\n',
        [SEND]: [
          "import type { Wait } from '../../tests/public.port';",
          "import type { WaitService } from '../../tests/services/wait.service';",
          "import type { Room } from '../../rooms/public.port';",
          'export type S = [Wait, WaitService, Room];',
          '',
        ].join('\n'),
      },
      graph({ chats: ['tests'], tests: [], rooms: [] }),
    );
    expect(moduleProblems(project)).toStrictEqual([
      S030(
        `${SEND}:2`,
        'O módulo chats importa src/server/modules/tests/services/wait.service.ts, de dentro do módulo tests.',
        `Um módulo usa outro só pela porta dele (${TESTS_PORT}): o que não está nela é do módulo.`,
      ),
      S030(
        `${SEND}:3`,
        'O módulo chats usa rooms sem a aresta no grafo dos módulos.',
        `Declare rooms em app.modules.chats no ${QUALITY} (sem ciclo), ou tire o uso.`,
      ),
    ]);
  });

  test('[MODULE-BUS-U04] an edge that no import uses leaves the graph', () => {
    const project = app(
      { [CHATS_PORT]: A_TYPE, [TESTS_PORT]: A_TYPE },
      graph({
        chats: ['tests'],
        tests: [],
      }),
    );
    expect(moduleProblems(project)).toStrictEqual([
      S030(
        QUALITY,
        'A aresta chats → tests está no grafo, mas chats não importa nada de tests.',
        'Tire a aresta do grafo dos módulos.',
      ),
    ]);
  });

  test('[MODULE-BUS-U05] a port declares only types: a value in it is reported at its line', () => {
    const project = app({ [TESTS_PORT]: `${A_TYPE}export const B = 1;\n` }, graph({ tests: [] }));
    expect(moduleProblems(project)).toStrictEqual([
      S030(
        `${TESTS_PORT}:2`,
        'A porta exporta B, um valor.',
        'A porta só declara tipos (recortes dos repositories e services do módulo); a montagem do módulo cria o que ela expõe.',
      ),
    ]);
  });

  test('[MODULE-BUS-U06] without the graph in the manifest there is nothing to check', () => {
    const project = app(
      { [SEND]: "import type { W } from '../../tests/services/wait.service';\n" },
      MANIFEST,
    );
    expect(moduleProblems(project)).toStrictEqual([]);
  });
});
