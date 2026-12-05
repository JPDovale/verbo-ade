import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { classProblems } from './classes.js';
import { loadApp, type AppProject } from './project.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'main/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'main/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'main/shared/providers/*/mocks': { role: 'mock', description: 'Os dublês das specs.' },
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas do módulo.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks do módulo.' },
      'renderer/src/modules/*/catalogs': { role: 'catalog', description: 'Os textos.' },
      'renderer/src/modules/*/reducers': { role: 'reducer', description: 'Os estados puros.' },
      'renderer/src/design-system/primitives': {
        role: 'primitive',
        description: 'O HTML e o estilo.',
      },
      'renderer/src/design-system/patterns': {
        role: 'pattern',
        description: 'As composições.',
      },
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
  const root = mkdtempSync(join(tmpdir(), 'verbo-classes-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const SERVICE = 'src/main/modules/system/services/versions.service.ts';
const HANDLER = 'src/main/modules/system/handlers/versions.handler.ts';
const PROVIDER = 'src/main/shared/providers/runtime-info/runtime-info.provider.ts';
const VIEW = 'src/renderer/src/modules/home/views/welcome.view.tsx';
const HOOK = 'src/renderer/src/modules/system/hooks/use-versions.hook.ts';
const CATALOG = 'src/renderer/src/modules/system/catalogs/pt.catalog.ts';
const REDUCER = 'src/renderer/src/modules/system/reducers/tiles.reducer.ts';

const EXPORT_HINT =
  'Um arquivo, uma coisa: o export tem o nome do arquivo (tipos podem acompanhar).';

function wrongExport(location: string, message: string) {
  return { code: 'VERBO-S008', location, message, hint: EXPORT_HINT };
}

function wrongMethods(location: string, message: string, role: string) {
  return {
    code: 'VERBO-S008',
    location,
    message,
    hint: `Um caso de uso por ${role}: divida em outra classe, ou torne o resto private.`,
  };
}

describe('classProblems', () => {
  test('[CLASSE-BUS-U01] every role exporting only the thing named after the file passes', () => {
    const project = app({
      'src/main/index.ts': 'export const a = 1;\nexport const b = 2;\n',
      'src/shared/kernel/result.ts': 'export function ok() {}\nexport function fail() {}\n',
      [PROVIDER]: 'export abstract class RuntimeInfoProvider {\n  abstract versions(): R;\n}\n',
      'src/main/shared/providers/runtime-info/adapters/process.adapter.ts':
        'export class ProcessAdapter {}\n',
      'src/main/shared/providers/runtime-info/mocks/fixed.mock.ts': 'export class FixedMock {}\n',
      [HANDLER]: [
        'export type Versions = string;',
        'export class VersionsHandler {',
        '  readonly contract = systemContract.versions;',
        '  constructor(private readonly service: VersionsService) {}',
        '  handle() { return this.service.execute(); }',
        '  private helper() {}',
        '  protected other() {}',
        '  static create() {}',
        '  get value() { return 1; }',
        '}',
        '',
      ].join('\n'),
      [SERVICE]: [
        'export interface Versions { readonly node: string }',
        'export abstract class VersionsService {',
        '  abstract execute(): Versions;',
        '}',
        '',
      ].join('\n'),
      [VIEW]: 'export function WelcomeView() {\n  return null;\n}\n',
      'src/renderer/src/modules/system/components/versions-list.component.tsx':
        'export function VersionsListComponent() {\n  return null;\n}\n',
      [HOOK]: 'export type State = 1;\nexport function useVersions() {\n  return 1;\n}\n',
    });
    expect(classProblems(project)).toStrictEqual([]);
  });

  test('[CLASSE-BUS-U02] an export with another name is reported with the expected class', () => {
    const project = app({
      [SERVICE]: 'export class Versions {\n  execute() {}\n}\n',
      'src/main/shared/providers/runtime-info/adapters/process.adapter.ts':
        'export class Process {}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        SERVICE,
        'O arquivo exporta Versions; deve exportar só a classe VersionsService.',
      ),
      wrongExport(
        'src/main/shared/providers/runtime-info/adapters/process.adapter.ts',
        'O arquivo exporta Process; deve exportar só a classe ProcessAdapter.',
      ),
    ]);
  });

  test('[CLASSE-BUS-U03] the provider is named after its folder, not after the file', () => {
    const project = app({
      'src/main/shared/providers/runtime-info/runtime.provider.ts':
        'export abstract class RuntimeProvider {}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        'src/main/shared/providers/runtime-info/runtime.provider.ts',
        'O arquivo exporta RuntimeProvider; deve exportar só a classe RuntimeInfoProvider.',
      ),
    ]);
  });

  test('[CLASSE-BUS-U04] two exports, or none, are reported', () => {
    const project = app({
      'src/main/shared/providers/runtime-info/mocks/fixed.mock.ts':
        'export class FixedMock {}\nexport const other = 1;\n',
      'src/main/shared/providers/runtime-info/mocks/empty.mock.ts': 'export type Empty = 1;\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        'src/main/shared/providers/runtime-info/mocks/empty.mock.ts',
        'O arquivo exporta nada; deve exportar só a classe EmptyMock.',
      ),
      wrongExport(
        'src/main/shared/providers/runtime-info/mocks/fixed.mock.ts',
        'O arquivo exporta FixedMock, other; deve exportar só a classe FixedMock.',
      ),
    ]);
  });

  test('[CLASSE-BUS-U05] a view or hook must be a function: a const or a class is reported', () => {
    const project = app({
      [VIEW]: 'export const WelcomeView = () => null;\n',
      [HOOK]: 'export class useVersions {}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(VIEW, 'O arquivo exporta WelcomeView; deve exportar só a função WelcomeView.'),
      wrongExport(HOOK, 'O arquivo exporta useVersions; deve exportar só a função useVersions.'),
    ]);
  });

  test('[CLASSE-BUS-U06] the hook is named in camelCase after the file, and a class must be a class', () => {
    const project = app({
      [HOOK]: 'export function UseVersions() {}\n',
      'src/main/shared/providers/runtime-info/adapters/process.adapter.ts':
        'export function ProcessAdapter() {}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        'src/main/shared/providers/runtime-info/adapters/process.adapter.ts',
        'O arquivo exporta ProcessAdapter; deve exportar só a classe ProcessAdapter.',
      ),
      wrongExport(HOOK, 'O arquivo exporta UseVersions; deve exportar só a função useVersions.'),
    ]);
  });

  test('[CLASSE-BUS-U13] a catalog exports one constant and a reducer one function, camelCase with the suffix', () => {
    const project = app({
      [CATALOG]:
        'export interface Wording { readonly a: string }\nexport const ptCatalog = { a: "a" };\n',
      [REDUCER]: 'export const tilesReducer = () => null;\n',
      'src/renderer/src/modules/system/catalogs/en.catalog.ts': 'export function enCatalog() {}\n',
      'src/renderer/src/modules/system/reducers/dock.reducer.ts':
        'export function dockReducer() {}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        'src/renderer/src/modules/system/catalogs/en.catalog.ts',
        'O arquivo exporta enCatalog; deve exportar só a constante enCatalog.',
      ),
      wrongExport(
        REDUCER,
        'O arquivo exporta tilesReducer; deve exportar só a função tilesReducer.',
      ),
    ]);
  });

  test('[CLASSE-BUS-U07] a service with another public method is reported at the class line', () => {
    const project = app({
      [SERVICE]: [
        'import { x } from "./x";',
        'export class VersionsService {',
        '  execute() {}',
        '  public extra() {}',
        '  abstract more(): void;',
        '}',
        '',
      ].join('\n'),
    });
    expect(classProblems(project)).toStrictEqual([
      wrongMethods(
        `${SERVICE}:2`,
        'VersionsService tem os métodos públicos execute, extra, more; deve ter só execute().',
        'service',
      ),
    ]);
  });

  test('[CLASSE-BUS-U08] a handler without handle(), or with another single method, is reported', () => {
    const project = app({
      [HANDLER]: 'export class VersionsHandler {\n  private handle() {}\n}\n',
      'src/main/modules/system/handlers/other.handler.ts':
        'export class OtherHandler {\n  execute() {}\n}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongMethods(
        'src/main/modules/system/handlers/other.handler.ts:1',
        'OtherHandler tem os métodos públicos execute; deve ter só handle().',
        'handler',
      ),
      wrongMethods(
        `${HANDLER}:1`,
        'VersionsHandler tem os métodos públicos (nenhum); deve ter só handle().',
        'handler',
      ),
    ]);
  });

  test('[CLASSE-BUS-U09] a method with a literal key is named ?', () => {
    const project = app({
      [SERVICE]: 'export class VersionsService {\n  "execute"() {}\n}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongMethods(
        `${SERVICE}:1`,
        'VersionsService tem os métodos públicos ?; deve ter só execute().',
        'service',
      ),
    ]);
  });

  test('[CLASSE-BUS-U10] a service without a class gets only the export problem', () => {
    const project = app({
      [SERVICE]: 'export function versionsService() {}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        SERVICE,
        'O arquivo exporta versionsService; deve exportar só a classe VersionsService.',
      ),
    ]);
  });

  test('[CLASSE-BUS-U11] export and method problems come together, and other roles keep many methods', () => {
    const project = app({
      [SERVICE]: [
        'export class Versions {',
        '  execute() {}',
        '  other() {}',
        '}',
        'export const extra = 1;',
        '',
      ].join('\n'),
      'src/main/shared/providers/runtime-info/adapters/process.adapter.ts':
        'export class ProcessAdapter {\n  a() {}\n  b() {}\n}\n',
    });
    expect(classProblems(project)).toStrictEqual([
      wrongExport(
        SERVICE,
        'O arquivo exporta Versions, extra; deve exportar só a classe VersionsService.',
      ),
      wrongMethods(
        `${SERVICE}:1`,
        'Versions tem os métodos públicos execute, other; deve ter só execute().',
        'service',
      ),
    ]);
  });

  test('[CLASSE-BUS-U12] primitives and patterns export one function named after the file, without a suffix', () => {
    const primitive = 'src/renderer/src/design-system/primitives/icon-button.primitive.tsx';
    const pattern = 'src/renderer/src/design-system/patterns/empty-state.pattern.tsx';
    const clean = app({
      [primitive]: 'export function IconButton() {\n  return null;\n}\n',
      [pattern]: 'export type Props = 1;\nexport function EmptyState() {\n  return null;\n}\n',
    });
    const suffixed = app({
      [primitive]: 'export function IconButtonPrimitive() {\n  return null;\n}\n',
      [pattern]: 'export const EmptyState = () => null;\n',
    });
    expect(classProblems(clean)).toStrictEqual([]);
    expect(classProblems(suffixed)).toStrictEqual([
      wrongExport(pattern, 'O arquivo exporta EmptyState; deve exportar só a função EmptyState.'),
      wrongExport(
        primitive,
        'O arquivo exporta IconButtonPrimitive; deve exportar só a função IconButton.',
      ),
    ]);
  });
});
