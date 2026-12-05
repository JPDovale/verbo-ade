import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { ipcProblems } from './ipc.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'shared/contracts': { role: 'contract', description: 'Os contratos do IPC.' },
      'shared/bridge': { role: 'bridge', description: 'Os contratos expostos ao renderer.' },
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
    },
    packages: { shared: ['zod'], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-ipc-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const CONTRACTS = 'src/shared/contracts';
const CONTRACT = `${CONTRACTS}/system.contract.ts`;
const BRIDGE = 'src/shared/bridge/verbo.bridge.ts';
const HANDLERS = 'src/main/modules/system/handlers';
const HANDLER = `${HANDLERS}/versions.handler.ts`;
const IMPORT = "import { systemContract } from '../../../../shared/contracts/system.contract';";

function contractOf(operations: readonly string[]): string {
  return [
    "import { z } from 'zod';",
    "import { defineContract } from '../kernel/contract';",
    "export const systemContract = defineContract('system', {",
    ...operations.map((name) => `  ${name}: { input: z.strictObject({}), output: z.string() },`),
    '});',
    '',
  ].join('\n');
}

function handlerOf(lines: readonly string[]): string {
  return [...lines, ''].join('\n');
}

const BRIDGE_CODE =
  "import { systemContract } from '../contracts/system.contract';\nexport const verboContracts = { system: systemContract };\n";

function serving(operation: string): string {
  return handlerOf([
    IMPORT,
    `export class VersionsHandler {`,
    `  readonly contract = systemContract.${operation};`,
    '  handle() {}',
    '}',
  ]);
}

function S004(location: string, message: string, hint: string) {
  return { code: 'VERBO-S004', location, message, hint };
}

const COVERAGE_HINT =
  'Toda operação de contrato tem exatamente um handler em src/<main|server>/modules/<módulo>/handlers.';
const UNDECLARED_HINT =
  'Declare readonly contract = <x>Contract.<operação>, importando o contrato de src/shared/contracts.';
const LITERAL_HINT =
  'Use o canal da operação do contrato (<x>Contract.<operação>.channel), ou a ponte.';

function malformed(file: string, name: string, namespace: string) {
  return S004(
    `${CONTRACTS}/${file}`,
    `O contrato exporta só const ${name} = defineContract('${namespace}', { … }) (e os eventos dele).`,
    'O namespace é o nome do arquivo: o canal de cada operação sai daí, nunca escrito à mão.',
  );
}

function undeclared(file: string) {
  return S004(file, 'O handler não declara a operação que atende.', UNDECLARED_HINT);
}

function literal(location: string, channel: string) {
  return S004(location, `O canal "${channel}" está escrito à mão.`, LITERAL_HINT);
}

describe('ipcProblems', () => {
  test('[IPC-BUS-U01] a contract exposed in the bridge, with one handler per operation, passes', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions', 'ping']),
      [BRIDGE]: BRIDGE_CODE,
      [HANDLER]: handlerOf([
        "import { z } from 'zod';",
        IMPORT,
        'export class VersionsHandler {',
        "  readonly label = 'x';",
        '  constructor(private readonly service: VersionsService) {}',
        '  readonly contract = systemContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/ping.handler.ts`]: handlerOf([
        "import { systemContract, type Other } from '../../../../shared/contracts/system.contract';",
        'export const helper = 1;',
        'export class PingHandler {',
        '  readonly contract = systemContract.ping;',
        '}',
      ]),
      'src/main/index.ts': 'export const channel = systemContract.versions.channel;\n',
      'src/renderer/src/main.tsx': 'export const page = <p>system:versions</p>;\n',
      'src/main/modules/system/services/versions.service.ts': 'export const a = "system";\n',
    });
    expect(ipcProblems(project)).toStrictEqual([]);
  });

  test('[IPC-BUS-U02] a contract outside the shape defineContract(<file name>, { … }) is reported', () => {
    const project = app({
      [`${CONTRACTS}/files.contract.ts`]:
        "export const filesContract = defineContract('arquivos', {});\n",
      [`${CONTRACTS}/jobs.contract.ts`]:
        "export const jobsContract = defineContract('jobs', {});\nexport const extra = 1;\n",
      [`${CONTRACTS}/logs.contract.ts`]: 'export function logsContract() {}\n',
      [`${CONTRACTS}/notes.contract.ts`]: "export const notes = defineContract('notes', {});\n",
      [`${CONTRACTS}/tags.contract.ts`]: "export const tagsContract = defineContract('tags', s);\n",
      [`${CONTRACTS}/users.contract.ts`]:
        "export const usersContract = makeContract('users', {});\n",
      [`${CONTRACTS}/empty.contract.ts`]: 'export const emptyContract = defineContract();\n',
      [`${CONTRACTS}/none.contract.ts`]: 'export type None = 1;\n',
      [`${CONTRACTS}/solo.contract.ts`]: "export const soloContract = defineContract('solo');\n",
      [`${CONTRACTS}/wrapped.contract.ts`]:
        "export const wrappedContract = new defineContract('wrapped', {});\n",
    });
    expect(ipcProblems(project)).toStrictEqual([
      malformed('empty.contract.ts', 'emptyContract', 'empty'),
      malformed('files.contract.ts', 'filesContract', 'files'),
      malformed('jobs.contract.ts', 'jobsContract', 'jobs'),
      malformed('logs.contract.ts', 'logsContract', 'logs'),
      malformed('none.contract.ts', 'noneContract', 'none'),
      malformed('notes.contract.ts', 'notesContract', 'notes'),
      malformed('solo.contract.ts', 'soloContract', 'solo'),
      malformed('tags.contract.ts', 'tagsContract', 'tags'),
      malformed('users.contract.ts', 'usersContract', 'users'),
      malformed('wrapped.contract.ts', 'wrappedContract', 'wrapped'),
    ]);
  });

  test('[IPC-BUS-U03] the contract name and namespace come from the kebab file name', () => {
    const project = app({
      [`${CONTRACTS}/user-tags.contract.ts`]:
        "export const userTagsContract = defineContract('user-tags', {});\n",
      [BRIDGE]: 'export const verboContracts = { userTags: userTagsContract };\n',
    });
    expect(ipcProblems(project)).toStrictEqual([]);
  });

  test('[IPC-BUS-U04] an operation without a handler, or with two, is reported on the contract', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions', 'ping']),
      [BRIDGE]: BRIDGE_CODE,
      [HANDLER]: serving('versions'),
      [`${HANDLERS}/again.handler.ts`]: serving('versions'),
    });
    expect(ipcProblems(project)).toStrictEqual([
      S004(
        CONTRACT,
        `A operação versions tem 2 handlers: ${HANDLERS}/again.handler.ts, ${HANDLER}.`,
        COVERAGE_HINT,
      ),
      S004(CONTRACT, 'A operação ping não tem handler.', COVERAGE_HINT),
    ]);
  });

  test('[IPC-BUS-U05] a handler that does not point to an operation of an imported contract is reported', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions']),
      [BRIDGE]: BRIDGE_CODE,
      'src/shared/kernel/system.ts': 'export const systemContract = {};\n',
      [`${HANDLERS}/a.handler.ts`]: handlerOf(['export class AHandler {', '  handle() {}', '}']),
      [`${HANDLERS}/b.handler.ts`]: serving('other'),
      [`${HANDLERS}/c.handler.ts`]: handlerOf([
        'const systemContract = { versions: 1 };',
        'export class CHandler {',
        '  readonly contract = systemContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/d.handler.ts`]: handlerOf([
        "import { systemContract } from '../../../../shared/kernel/system';",
        'export class DHandler {',
        '  readonly contract = systemContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/e.handler.ts`]: handlerOf([
        "import { otherContract } from '../../../../shared/contracts/system.contract';",
        'export class EHandler {',
        '  readonly contract = otherContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/f.handler.ts`]: handlerOf([
        IMPORT,
        'export class FHandler {',
        '  contract() { return systemContract.versions; }',
        '  readonly other = systemContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/g.handler.ts`]: handlerOf([
        IMPORT,
        'export class GHandler {',
        '  readonly contract = systemContract;',
        '}',
      ]),
      [`${HANDLERS}/h.handler.ts`]: handlerOf([
        "import { systemContract } from './missing';",
        'export class HHandler {',
        '  readonly contract = systemContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/i.handler.ts`]: handlerOf([
        "export { systemContract } from '../../../../shared/contracts/system.contract';",
        'export class IHandler {',
        '  readonly contract = systemContract.versions;',
        '}',
      ]),
      [`${HANDLERS}/j.handler.ts`]: handlerOf([
        IMPORT,
        'export const handler = { contract: systemContract.versions };',
      ]),
    });
    expect(ipcProblems(project)).toStrictEqual([
      undeclared(`${HANDLERS}/a.handler.ts`),
      undeclared(`${HANDLERS}/b.handler.ts`),
      undeclared(`${HANDLERS}/c.handler.ts`),
      undeclared(`${HANDLERS}/d.handler.ts`),
      undeclared(`${HANDLERS}/e.handler.ts`),
      undeclared(`${HANDLERS}/f.handler.ts`),
      undeclared(`${HANDLERS}/g.handler.ts`),
      undeclared(`${HANDLERS}/h.handler.ts`),
      undeclared(`${HANDLERS}/i.handler.ts`),
      undeclared(`${HANDLERS}/j.handler.ts`),
      S004(CONTRACT, 'A operação versions não tem handler.', COVERAGE_HINT),
    ]);
  });

  test('[IPC-BUS-U06] a handler of a malformed contract is not serving it', () => {
    const project = app({
      [CONTRACT]: "export const systemContract = defineContract('sistema', { versions: {} });\n",
      [HANDLER]: serving('versions'),
    });
    expect(ipcProblems(project)).toStrictEqual([
      malformed('system.contract.ts', 'systemContract', 'system'),
      undeclared(HANDLER),
    ]);
  });

  test('[IPC-BUS-U07] a contract named only in a string, or outside the bridge, is not exposed', () => {
    const project = app({
      [CONTRACT]: contractOf([]),
      [`${CONTRACTS}/notes.contract.ts`]:
        "export const notesContract = defineContract('notes', {});\n",
      [`${CONTRACTS}/tags.contract.ts`]:
        "export const tagsContract = defineContract('tags', {});\n",
      [BRIDGE]: "export const verboContracts = { system: 'systemContract' };\n",
      'src/shared/bridge/other.bridge.ts': 'export const more = [tagsContract];\n',
      'src/main/modules/system/services/versions.service.ts': 'export const n = notesContract;\n',
    });
    const hint =
      'Inclua o contrato em src/shared/bridge/verbo.bridge.ts (é por ali que o renderer o enxerga).';
    expect(ipcProblems(project)).toStrictEqual([
      S004(`${CONTRACTS}/notes.contract.ts`, 'notesContract não está exposto na ponte.', hint),
      S004(CONTRACT, 'systemContract não está exposto na ponte.', hint),
    ]);
  });

  test('[IPC-BUS-U08] a channel written by hand is reported anywhere but in the contracts', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions']),
      [`${CONTRACTS}/notes.contract.ts`]: [
        "export const notesContract = defineContract('notes', { read: {} });",
        "export const channel = 'system:versions';",
        '',
      ].join('\n'),
      [BRIDGE]: BRIDGE_CODE,
      [HANDLER]: serving('versions'),
      'src/main/index.ts': "ipc.handle('system:versions');\nipc.handle(`system:versions`);\n",
      'src/renderer/src/modules/system/hooks/use-versions.hook.ts': [
        "const a = 'system:other';",
        "const b = 'notes:read';",
        "const c = 'system:versions';",
        'const d = 1;',
        '',
      ].join('\n'),
      'src/renderer/src/modules/system/hooks/use-versions.hook.business.unit.spec.ts':
        "const a = 'system:versions';\n",
    });
    expect(ipcProblems(project)).toStrictEqual([
      malformed('notes.contract.ts', 'notesContract', 'notes'),
      literal('src/main/index.ts:1', 'system:versions'),
      literal('src/renderer/src/modules/system/hooks/use-versions.hook.ts:3', 'system:versions'),
    ]);
  });

  test('[IPC-BUS-U09] contract, handler, coverage, bridge and channel problems come in this order', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions']),
      [`${CONTRACTS}/bad.contract.ts`]: 'export const bad = 1;\n',
      [`${HANDLERS}/a.handler.ts`]: handlerOf(['export class AHandler {}']),
      'src/main/index.ts': "const channel = 'system:versions';\n",
    });
    expect(ipcProblems(project)).toStrictEqual([
      malformed('bad.contract.ts', 'badContract', 'bad'),
      undeclared(`${HANDLERS}/a.handler.ts`),
      S004(CONTRACT, 'A operação versions não tem handler.', COVERAGE_HINT),
      S004(
        CONTRACT,
        'systemContract não está exposto na ponte.',
        'Inclua o contrato em src/shared/bridge/verbo.bridge.ts (é por ali que o renderer o enxerga).',
      ),
      literal('src/main/index.ts:1', 'system:versions'),
    ]);
  });

  test('[IPC-BUS-U10] a method named contract does not hide the contract property', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions']),
      [BRIDGE]: BRIDGE_CODE,
      [HANDLER]: handlerOf([
        IMPORT,
        'export class VersionsHandler {',
        '  contract() {}',
        '  readonly contract = systemContract.versions;',
        '}',
      ]),
    });
    expect(ipcProblems(project)).toStrictEqual([]);
  });
  test('[IPC-BUS-U11] a handler may import the contract under another name', () => {
    const project = app({
      [CONTRACT]: contractOf(['versions']),
      [BRIDGE]: BRIDGE_CODE,
      [HANDLER]: handlerOf([
        "import { systemContract as system } from '../../../../shared/contracts/system.contract';",
        'export class VersionsHandler {',
        '  readonly contract = system.versions;',
        '  handle() {}',
        '}',
      ]),
    });
    expect(ipcProblems(project)).toStrictEqual([]);
  });

  test('[IPC-BUS-U12] an operation written as a quoted key keeps its name', () => {
    const project = app({
      [CONTRACT]: contractOf(["'versions'"]),
      [BRIDGE]: BRIDGE_CODE,
    });
    expect(ipcProblems(project)).toStrictEqual([
      S004(CONTRACT, 'A operação versions não tem handler.', COVERAGE_HINT),
    ]);
  });

  test('[IPC-BUS-U13] beside the contract, a contract file may export only its events', () => {
    const project = app({
      [`${CONTRACTS}/notes.contract.ts`]:
        "export const notesContract = defineContract('notes', {});\nexport const notesEvents = defineEvents('notes', {});\n",
      [`${CONTRACTS}/tags.contract.ts`]:
        "export const tagsContract = defineContract('tags', {});\nexport const tagsEvents = defineEvents('tags', {});\nexport const extra = 1;\n",
      [BRIDGE]: 'export const verboContracts = { notes: notesContract, tags: tagsContract };\n',
    });
    expect(ipcProblems(project)).toStrictEqual([
      malformed('tags.contract.ts', 'tagsContract', 'tags'),
    ]);
  });
});
