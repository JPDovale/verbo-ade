import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { injectionProblems } from './injection.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'main/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'main/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'main/modules/*/repositories': { role: 'repository', description: 'Os dados persistidos.' },
    },
    packages: { shared: [], main: [], preload: [], renderer: [], primitives: [] },
  },
  tools: {},
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function app(files: Readonly<Record<string, string>>): AppProject {
  const root = mkdtempSync(join(tmpdir(), 'verbo-injection-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const SERVICE = 'src/main/modules/system/services/versions.service.ts';
const HANDLER = 'src/main/modules/system/handlers/versions.handler.ts';
const ADAPTER = 'src/main/shared/providers/runtime/adapters/process.adapter.ts';
const REPOSITORY = 'src/main/modules/system/repositories/versions.repository.ts';

const CREATED_HINT =
  'Receba-a pelo construtor; só a montagem (src/main/index.ts, src/server/index.ts) cria adapters, services e handlers.';
const SERVICE_HINT =
  'Um service recebe só providers (a interface, nunca o adapter), repositories, services e as portas de outros módulos.';
const REPOSITORY_HINT = 'Um repository recebe só providers (a interface, nunca o adapter).';
const HANDLER_HINT = 'Um handler recebe só services.';

function created(location: string, name: string) {
  return {
    code: 'VERBO-S007',
    location,
    message: `new ${name}(): dependência criada à mão.`,
    hint: CREATED_HINT,
  };
}

function received(location: string, message: string, hint: string) {
  return { code: 'VERBO-S007', location, message, hint };
}

describe('injectionProblems', () => {
  test('[INJECT-BUS-U01] dependencies received by the constructor and wired by the entry pass', () => {
    const project = app({
      'src/main/index.ts': [
        'const runtime = new ProcessAdapter(process.versions);',
        'export const handler = new VersionsHandler(new VersionsService(runtime));',
        '',
      ].join('\n'),
      [SERVICE]: [
        'export class VersionsService {',
        '  constructor(',
        '    private readonly runtime: RuntimeProvider,',
        '    readonly other: OtherService,',
        '  ) {}',
        '  execute() { return new Map([[1, 2]]); }',
        '}',
        '',
      ].join('\n'),
      [HANDLER]: [
        'export class VersionsHandler {',
        '  constructor(private readonly service: VersionsService) {}',
        '  handle() { return this.service.execute(); }',
        '}',
        '',
      ].join('\n'),
      [ADAPTER]: [
        'export class ProcessAdapter extends RuntimeProvider {',
        '  constructor(private readonly reported: Record<string, string>) { super(); }',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([]);
  });

  test('[INJECT-BUS-U02] new of an adapter, service, handler, mock or provider is reported with its line', () => {
    const project = app({
      [SERVICE]: [
        'export class VersionsService {',
        '  execute() {',
        '    new ProcessAdapter();',
        '    new OtherService();',
        '    new VersionsHandler();',
        '    new FixedMock();',
        '    new RuntimeProvider();',
        '  }',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([
      created(`${SERVICE}:3`, 'ProcessAdapter'),
      created(`${SERVICE}:4`, 'OtherService'),
      created(`${SERVICE}:5`, 'VersionsHandler'),
      created(`${SERVICE}:6`, 'FixedMock'),
      created(`${SERVICE}:7`, 'RuntimeProvider'),
    ]);
  });

  test('[INJECT-BUS-U03] new of other classes, or of a member, is not a hand-made dependency', () => {
    const project = app({
      [ADAPTER]: [
        'export class ProcessAdapter {',
        '  run() {',
        '    new ServiceLocator();',
        '    new Map();',
        '    new deps.OtherService();',
        '    new (factory())();',
        '    buildService();',
        '  }',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([]);
  });

  test('[INJECT-BUS-U04] a service that receives something besides providers and services is reported', () => {
    const project = app({
      [SERVICE]: [
        'export class VersionsService {',
        '  constructor(',
        '    private readonly runtime: ProcessAdapter,',
        '    locator: ServiceLocator,',
        '    plain,',
        '    union: RuntimeProvider | OtherService,',
        '    wrapped: Readonly<RuntimeProvider>,',
        '    readonly ok: RuntimeProvider,',
        '    generic: OtherService<string>,',
        '  ) {}',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([
      received(`${SERVICE}:3`, 'VersionsService recebe runtime: ProcessAdapter.', SERVICE_HINT),
      received(`${SERVICE}:4`, 'VersionsService recebe locator: ServiceLocator.', SERVICE_HINT),
      received(`${SERVICE}:5`, 'VersionsService recebe plain: (sem tipo).', SERVICE_HINT),
      received(`${SERVICE}:6`, 'VersionsService recebe union: (sem tipo).', SERVICE_HINT),
      received(`${SERVICE}:7`, 'VersionsService recebe wrapped: Readonly.', SERVICE_HINT),
    ]);
  });

  test('[INJECT-BUS-U05] a handler receives only services, not providers', () => {
    const project = app({
      [HANDLER]: [
        'export class VersionsHandler {',
        '  constructor(',
        '    private readonly runtime: RuntimeProvider,',
        '    private readonly service: VersionsService,',
        '    locator: ServiceLocator,',
        '  ) {}',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([
      received(`${HANDLER}:3`, 'VersionsHandler recebe runtime: RuntimeProvider.', HANDLER_HINT),
      received(`${HANDLER}:5`, 'VersionsHandler recebe locator: ServiceLocator.', HANDLER_HINT),
    ]);
  });

  test('[INJECT-BUS-U06] roles without a constructor rule, and files without a class, are not checked', () => {
    const project = app({
      [ADAPTER]: [
        'export class ProcessAdapter {',
        '  constructor(private readonly reported: Record<string, string>, raw) {}',
        '}',
        '',
      ].join('\n'),
      [SERVICE]: 'export function versions(raw: string) {\n  return raw;\n}\n',
    });
    expect(injectionProblems(project)).toStrictEqual([]);
  });

  test('[INJECT-BUS-U07] creations and parameters are reported together, file by file', () => {
    const project = app({
      [HANDLER]: [
        'export class VersionsHandler {',
        '  constructor(private readonly runtime: RuntimeProvider) {}',
        '  handle() { return new VersionsService(); }',
        '}',
        '',
      ].join('\n'),
      [SERVICE]: [
        'export class VersionsService {',
        '  constructor(raw: Clock) { new ProcessAdapter(raw); }',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([
      created(`${HANDLER}:3`, 'VersionsService'),
      received(`${HANDLER}:2`, 'VersionsHandler recebe runtime: RuntimeProvider.', HANDLER_HINT),
      created(`${SERVICE}:2`, 'ProcessAdapter'),
      received(`${SERVICE}:2`, 'VersionsService recebe raw: Clock.', SERVICE_HINT),
    ]);
  });

  test('[INJECT-BUS-U08] the constructor checked is the one of the exported class, after other exports', () => {
    const project = app({
      [SERVICE]: [
        'export const helper = 1;',
        'export class VersionsService {',
        '  constructor(raw: Clock) {}',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([
      received(`${SERVICE}:3`, 'VersionsService recebe raw: Clock.', SERVICE_HINT),
    ]);
  });

  test('[INJECT-BUS-U09] a service receives repositories, and new of a repository is hand-made', () => {
    const project = app({
      [SERVICE]: [
        'export class VersionsService {',
        '  constructor(private readonly versions: VersionsRepository) {}',
        '  execute() { return new OtherRepository(); }',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([created(`${SERVICE}:3`, 'OtherRepository')]);
  });

  test('[INJECT-BUS-U10] a repository receives only providers', () => {
    const project = app({
      [REPOSITORY]: [
        'export class VersionsRepository {',
        '  constructor(',
        '    private readonly documents: DocumentsProvider,',
        '    private readonly service: VersionsService,',
        '    other: OtherRepository,',
        '    disk: DiskAdapter,',
        '    plain,',
        '  ) {}',
        '}',
        '',
      ].join('\n'),
    });
    expect(injectionProblems(project)).toStrictEqual([
      received(
        `${REPOSITORY}:4`,
        'VersionsRepository recebe service: VersionsService.',
        REPOSITORY_HINT,
      ),
      received(
        `${REPOSITORY}:5`,
        'VersionsRepository recebe other: OtherRepository.',
        REPOSITORY_HINT,
      ),
      received(`${REPOSITORY}:6`, 'VersionsRepository recebe disk: DiskAdapter.', REPOSITORY_HINT),
      received(`${REPOSITORY}:7`, 'VersionsRepository recebe plain: (sem tipo).', REPOSITORY_HINT),
    ]);
  });
});
