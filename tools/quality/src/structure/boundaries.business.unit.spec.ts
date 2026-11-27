import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { readSource } from '../shared/source.js';
import { loadApp, type AppProject } from './project.js';
import { boundaryProblems } from './boundaries.js';

const KERNEL = 'src/shared/kernel/result.ts';
const SERVICE = 'src/main/modules/notes/services/notes.service.ts';
const ADAPTER = 'src/main/shared/providers/fs/adapters/node-fs.adapter.ts';
const CONFIG = 'src/main/shared/config/env.ts';
const COMPONENT = 'src/renderer/src/modules/notes/components/list.component.tsx';
const PRIMITIVE = 'src/renderer/src/design-system/primitives/dialog.primitive.tsx';
const LOOSE_MAIN = 'src/main/loose.ts';
const LOOSE_PRELOAD = 'src/preload/loose.ts';
const LOOSE_RENDERER = 'src/renderer/loose.ts';
const MAIN_ENTRY = 'src/main/index.ts';
const PRELOAD_ENTRY = 'src/preload/index.ts';
const SERVER_SERVICE = 'src/server/modules/host/services/status.service.ts';
const SERVER_ADAPTER = 'src/server/shared/providers/transport/adapters/websocket.adapter.ts';
const LOOSE_SERVER = 'src/server/loose.ts';

type Packages = Manifest['app']['packages'];

const PACKAGES: Packages = {
  shared: ['zod'],
  main: ['zod', 'fs', 'node:path', '@scope/pkg'],
  preload: ['electron'],
  renderer: ['react', 'react-dom'],
  primitives: ['@radix-ui/react-dialog'],
};

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {
      [MAIN_ENTRY]: 'A montagem do processo principal.',
      [PRELOAD_ENTRY]: 'A ponte exposta ao renderer.',
    },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O núcleo comum.' },
      'main/shared/config': { role: 'config', description: 'As variáveis de ambiente.' },
      'main/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'server/shared/providers/*/adapters': {
        role: 'adapter',
        description: 'As integrações do servidor.',
      },
      'server/modules/*/services': { role: 'service', description: 'Os casos do servidor.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os componentes.' },
      'renderer/src/design-system/primitives': {
        role: 'primitive',
        description: 'As primitives.',
      },
      scripts: { role: 'kernel', description: 'Uma pasta fora dos processos.' },
    },
    packages: PACKAGES,
  },
  tools: {},
};

const MAIN_PACKAGE_HINT =
  'Pacotes e módulos do Node só entram por um adapter: crie (ou use) um provider em main/shared/providers e injete-o.';
const CROSSING_HINT =
  'Processos só conversam pelo IPC: declare a operação num contrato (src/shared/contracts) e chame-a pela ponte.';
const NODE_HINT =
  'O processo do Node só é lido num adapter (injetado pela montagem em src/main/index.ts).';
const DOM_HINT = 'Código universal, do main e do servidor não supõe navegador.';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function appOf(files: Readonly<Record<string, string>>, packages: Packages = PACKAGES): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-boundaries-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, { ...MANIFEST, app: { ...MANIFEST.app, packages } });
}

function found(code: string, location: string, message: string, hint: string) {
  return { code, location, message, hint };
}

describe('boundaryProblems', () => {
  test('[BOUNDA-BUS-U01] each process importing its own code, shared code and allowed packages is fine', () => {
    const project = appOf({
      [KERNEL]:
        "import { z } from 'zod';\nimport { y } from 'zod/v4';\nimport '../../root';\nimport './other';\n",
      'src/shared/kernel/other.ts': 'export const other = 1;\n',
      'src/root.ts': 'export const root = 1;\n',
      [SERVICE]: [
        "import { ok } from '../../../../shared/kernel/result';",
        "import { z } from 'zod';",
        "import { deep } from '@scope/pkg/deep';",
        "import { loose } from '../../../loose';",
        '',
      ].join('\n'),
      [LOOSE_MAIN]: 'export const loose = 1;\n',
      [COMPONENT]: [
        "import { useState } from 'react';",
        "import { createRoot } from 'react-dom/client';",
        "import { ok } from '../../../../../shared/kernel/result';",
        "import { loose } from '../../../../loose';",
        'export const width = window.innerWidth + document.title.length;',
        '',
      ].join('\n'),
      [PRELOAD_ENTRY]:
        "import { contextBridge } from 'electron';\nimport '../shared/kernel/result';\nimport './loose';\n",
      [LOOSE_PRELOAD]: 'export const loose = 1;\n',
      [LOOSE_RENDERER]: 'export const loose = 1;\n',
      'src/renderer/index.html': '<!doctype html>\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([]);
  });

  test('[BOUNDA-BUS-U02] importing the code of another process crosses the boundary', () => {
    const project = appOf({
      [KERNEL]: "import '../../main/loose';\n",
      [LOOSE_MAIN]: "import '../renderer/loose';\n",
      [LOOSE_RENDERER]: "\nimport '../preload/loose';\n",
      [LOOSE_PRELOAD]: "import { x } from '../renderer/loose.js';\n",
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S003',
        `${LOOSE_MAIN}:1`,
        `O processo main importa ${LOOSE_RENDERER}, do processo renderer.`,
        CROSSING_HINT,
      ),
      found(
        'VERBO-S003',
        `${LOOSE_PRELOAD}:1`,
        `O processo preload importa ${LOOSE_RENDERER}, do processo renderer.`,
        CROSSING_HINT,
      ),
      found(
        'VERBO-S003',
        `${LOOSE_RENDERER}:2`,
        `O processo renderer importa ${LOOSE_PRELOAD}, do processo preload.`,
        CROSSING_HINT,
      ),
      found(
        'VERBO-S003',
        `${KERNEL}:1`,
        `O processo shared importa ${LOOSE_MAIN}, do processo main.`,
        CROSSING_HINT,
      ),
    ]);
  });

  test('[BOUNDA-BUS-U03] main code outside adapters imports no Node module and no unlisted package', () => {
    const project = appOf({
      [SERVICE]: [
        "import { z } from 'zod';",
        "import { readFile } from 'fs';",
        "import { join } from 'node:path';",
        "import { chunk } from 'lodash';",
        "import { other } from '@scope/other';",
        '',
      ].join('\n'),
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found('VERBO-S005', `${SERVICE}:2`, 'service (main) não importa "fs".', MAIN_PACKAGE_HINT),
      found(
        'VERBO-S005',
        `${SERVICE}:3`,
        'service (main) não importa "node:path".',
        MAIN_PACKAGE_HINT,
      ),
      found(
        'VERBO-S005',
        `${SERVICE}:4`,
        'service (main) não importa "lodash".',
        MAIN_PACKAGE_HINT,
      ),
      found(
        'VERBO-S005',
        `${SERVICE}:5`,
        'service (main) não importa "@scope/other".',
        MAIN_PACKAGE_HINT,
      ),
    ]);
  });

  test('[BOUNDA-BUS-U04] code of the other processes imports only the packages of its process', () => {
    const project = appOf({
      [KERNEL]: "import { chunk } from 'lodash';\n",
      [COMPONENT]: "import { ipcRenderer } from 'electron';\n",
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S003',
        `${COMPONENT}:1`,
        'component (renderer) não importa "electron".',
        'O processo renderer só importa react, react-dom: o resto chega pela ponte (contratos) ou mora em outro processo.',
      ),
      found(
        'VERBO-S003',
        `${KERNEL}:1`,
        'kernel (shared) não importa "lodash".',
        'O processo shared só importa zod: o resto chega pela ponte (contratos) ou mora em outro processo.',
      ),
    ]);
  });

  test('[BOUNDA-BUS-U05] a process without packages imports only its own code', () => {
    const project = appOf({ [KERNEL]: "import { z } from 'zod';\n" }, { ...PACKAGES, shared: [] });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S003',
        `${KERNEL}:1`,
        'kernel (shared) não importa "zod".',
        'O processo shared só importa o próprio código: o resto chega pela ponte (contratos) ou mora em outro processo.',
      ),
    ]);
  });

  test('[BOUNDA-BUS-U06] adapters, entries and files outside the declared folders import any package', () => {
    const project = appOf({
      [ADAPTER]: "import { readFile } from 'node:fs';\nimport { app } from 'electron';\n",
      [MAIN_ENTRY]: "import { app } from 'electron';\nimport { join } from 'node:path';\n",
      [LOOSE_MAIN]: "import { chunk } from 'lodash';\n",
    });
    expect(boundaryProblems(project)).toStrictEqual([]);
  });

  test('[BOUNDA-BUS-U07] main code outside adapters and config reads no Node or browser global', () => {
    const project = appOf({
      [SERVICE]: [
        'export const a = process.cwd();',
        'export const b = window.name;',
        'export const c = [__dirname, __filename, global, sessionStorage];',
        '',
      ].join('\n'),
      [LOOSE_MAIN]: 'export const c = Buffer.from("x");\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S005',
        `${LOOSE_MAIN}:1`,
        'Este arquivo (main) lê a global "Buffer".',
        NODE_HINT,
      ),
      found('VERBO-S005', `${SERVICE}:1`, 'service (main) lê a global "process".', NODE_HINT),
      found('VERBO-S003', `${SERVICE}:2`, 'service (main) lê a global "window".', DOM_HINT),
      found('VERBO-S005', `${SERVICE}:3`, 'service (main) lê a global "__dirname".', NODE_HINT),
      found('VERBO-S005', `${SERVICE}:3`, 'service (main) lê a global "__filename".', NODE_HINT),
      found('VERBO-S005', `${SERVICE}:3`, 'service (main) lê a global "global".', NODE_HINT),
      found('VERBO-S003', `${SERVICE}:3`, 'service (main) lê a global "sessionStorage".', DOM_HINT),
    ]);
  });

  test('[BOUNDA-BUS-U08] adapters and config read Node globals but not browser ones', () => {
    const project = appOf({
      [ADAPTER]: 'export const a = process.cwd() + __dirname;\nexport const b = document.title;\n',
      [CONFIG]: 'export const c = process.env.A;\nexport const d = localStorage.length;\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found('VERBO-S003', `${CONFIG}:2`, 'config (main) lê a global "localStorage".', DOM_HINT),
      found('VERBO-S003', `${ADAPTER}:2`, 'adapter (main) lê a global "document".', DOM_HINT),
    ]);
  });

  test('[BOUNDA-BUS-U09] shared code reads neither Node nor browser globals', () => {
    const project = appOf({
      [KERNEL]: 'export const a = process.platform;\nexport const b = navigator.language;\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found('VERBO-S003', `${KERNEL}:1`, 'kernel (shared) lê a global "process".', NODE_HINT),
      found('VERBO-S003', `${KERNEL}:2`, 'kernel (shared) lê a global "navigator".', DOM_HINT),
    ]);
  });

  test('[BOUNDA-BUS-U10] preload and renderer code read browser globals but not Node ones', () => {
    const project = appOf({
      [COMPONENT]: 'export const a = window.name;\nexport const b = process.platform;\n',
      [LOOSE_PRELOAD]: 'export const c = sessionStorage.length;\nexport const d = require("x");\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S003',
        `${LOOSE_PRELOAD}:2`,
        'Este arquivo (preload) lê a global "require".',
        NODE_HINT,
      ),
      found(
        'VERBO-S003',
        `${COMPONENT}:2`,
        'component (renderer) lê a global "process".',
        NODE_HINT,
      ),
    ]);
  });

  test('[BOUNDA-BUS-U11] entries read any global', () => {
    const project = appOf({
      [MAIN_ENTRY]: 'export const a = process.cwd() + window.name + global.x;\n',
      [PRELOAD_ENTRY]: 'export const b = process.platform + __filename;\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([]);
  });

  test('[BOUNDA-BUS-U12] files outside the four processes are not checked', () => {
    const project = appOf({
      'src/tools.ts':
        "import { chunk } from 'lodash';\nimport './main/loose';\nprocess.cwd(); window.name;\n",
      [LOOSE_MAIN]: 'export const loose = 1;\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([]);
  });

  test('[BOUNDA-BUS-U13] a declared folder outside the processes has no package list to check', () => {
    const project = appOf({ 'src/scripts/x.ts': "import { chunk } from 'lodash';\n" });
    expect(boundaryProblems(project)).toStrictEqual([]);
  });

  test('[BOUNDA-BUS-U14] a spec keeps the process boundary but may read globals', () => {
    const spec = 'src/main/loose.spec.ts';
    const project = appOf({
      [spec]: "import '../renderer/loose';\nprocess.cwd(); window.name;\n",
      [LOOSE_RENDERER]: 'export const loose = 1;\n',
    });
    const withSpec: AppProject = {
      ...project,
      sources: new Map([...project.sources, [spec, readSource(project.root, spec)]]),
    };
    expect(boundaryProblems(withSpec)).toStrictEqual([
      found(
        'VERBO-S003',
        `${spec}:1`,
        `O processo main importa ${LOOSE_RENDERER}, do processo renderer.`,
        CROSSING_HINT,
      ),
    ]);
  });

  test('[BOUNDA-BUS-U15] code that is not a primitive imports no UI library', () => {
    const project = appOf({
      [COMPONENT]:
        "import { useState } from 'react';\nimport { Root } from '@radix-ui/react-dialog';\nimport { Title } from '@radix-ui/react-dialog/title';\n",
      [KERNEL]: "import { Root } from '@radix-ui/react-dialog';\n",
    });
    const hint =
      'Bibliotecas de UI entram só numa primitive (design-system/primitives): use a primitive que a embrulha, ou crie uma.';
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S019',
        `${COMPONENT}:2`,
        'component importa a biblioteca de UI "@radix-ui/react-dialog".',
        hint,
      ),
      found(
        'VERBO-S019',
        `${COMPONENT}:3`,
        'component importa a biblioteca de UI "@radix-ui/react-dialog/title".',
        hint,
      ),
      found(
        'VERBO-S019',
        `${KERNEL}:1`,
        'kernel importa a biblioteca de UI "@radix-ui/react-dialog".',
        hint,
      ),
    ]);
  });

  test('[BOUNDA-BUS-U16] a primitive imports the UI libraries and the renderer packages, nothing else', () => {
    const project = appOf({
      [PRIMITIVE]: [
        "import { useState } from 'react';",
        "import { Root } from '@radix-ui/react-dialog';",
        "import { chunk } from 'lodash';",
        '',
      ].join('\n'),
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S003',
        `${PRIMITIVE}:3`,
        'primitive (renderer) não importa "lodash".',
        'O processo renderer só importa react, react-dom, @radix-ui/react-dialog: o resto chega pela ponte (contratos) ou mora em outro processo.',
      ),
    ]);
  });

  test('[BOUNDA-BUS-U17] server code reaches its own and shared code, never another process', () => {
    const project = appOf({
      [SERVER_SERVICE]: [
        "import { ok } from '../../../../shared/kernel/result';",
        "import { loose } from '../../../loose';",
        "import { x } from '../../../../main/loose';",
        '',
      ].join('\n'),
      [LOOSE_SERVER]: "import '../renderer/loose';\n",
      [KERNEL]: "import '../../server/loose';\n",
      [LOOSE_MAIN]: "import '../server/loose';\n",
      [LOOSE_RENDERER]: 'export const loose = 1;\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S003',
        `${LOOSE_MAIN}:1`,
        `O processo main importa ${LOOSE_SERVER}, do processo server.`,
        CROSSING_HINT,
      ),
      found(
        'VERBO-S003',
        `${LOOSE_SERVER}:1`,
        `O processo server importa ${LOOSE_RENDERER}, do processo renderer.`,
        CROSSING_HINT,
      ),
      found(
        'VERBO-S003',
        `${SERVER_SERVICE}:3`,
        'O processo server importa src/main/loose.ts, do processo main.',
        CROSSING_HINT,
      ),
      found(
        'VERBO-S003',
        `${KERNEL}:1`,
        `O processo shared importa ${LOOSE_SERVER}, do processo server.`,
        CROSSING_HINT,
      ),
    ]);
  });

  test('[BOUNDA-BUS-U18] server code outside adapters takes packages only through an adapter of the server', () => {
    const hint =
      'Pacotes e módulos do Node só entram por um adapter: crie (ou use) um provider em server/shared/providers e injete-o.';
    const files = {
      [SERVER_SERVICE]: "import { z } from 'zod';\nimport { join } from 'node:path';\n",
      [SERVER_ADAPTER]:
        "import { WebSocketServer } from 'ws';\nimport { join } from 'node:path';\n",
    };
    expect(boundaryProblems(appOf(files))).toStrictEqual([
      found('VERBO-S005', `${SERVER_SERVICE}:1`, 'service (server) não importa "zod".', hint),
      found('VERBO-S005', `${SERVER_SERVICE}:2`, 'service (server) não importa "node:path".', hint),
    ]);
    expect(boundaryProblems(appOf(files, { ...PACKAGES, server: ['zod'] }))).toStrictEqual([
      found('VERBO-S005', `${SERVER_SERVICE}:2`, 'service (server) não importa "node:path".', hint),
    ]);
  });

  test('[BOUNDA-BUS-U19] server code reads Node globals only in adapters, and never browser ones', () => {
    const project = appOf({
      [SERVER_SERVICE]: 'export const a = process.cwd();\nexport const b = window.name;\n',
      [SERVER_ADAPTER]: 'export const c = process.pid;\nexport const d = document.title;\n',
    });
    expect(boundaryProblems(project)).toStrictEqual([
      found(
        'VERBO-S005',
        `${SERVER_SERVICE}:1`,
        'service (server) lê a global "process".',
        'O processo do Node só é lido num adapter (injetado pela montagem em src/server/index.ts).',
      ),
      found(
        'VERBO-S003',
        `${SERVER_SERVICE}:2`,
        'service (server) lê a global "window".',
        DOM_HINT,
      ),
      found(
        'VERBO-S003',
        `${SERVER_ADAPTER}:2`,
        'adapter (server) lê a global "document".',
        DOM_HINT,
      ),
    ]);
  });
});
