import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { loadApp, type AppProject } from './project.js';
import { providerProblems } from './providers.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: { 'src/main/index.ts': 'A montagem do processo principal.' },
    folders: {
      'main/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'main/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'main/shared/providers/*/mocks': { role: 'mock', description: 'Os dublês das specs.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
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
  const root = mkdtempSync(join(tmpdir(), 'imago-providers-'));
  roots.push(root);
  Object.entries(files).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  return loadApp(root, MANIFEST);
}

const FOLDER = 'src/main/shared/providers/runtime';
const PROVIDER = `${FOLDER}/runtime.provider.ts`;
const ADAPTER = `${FOLDER}/adapters/process.adapter.ts`;
const MOCK = `${FOLDER}/mocks/fixed.mock.ts`;

const RUNTIME_PROVIDER = [
  "import type { Result } from '../../../../shared/kernel/result';",
  'export interface Versions { readonly node: string }',
  'export abstract class RuntimeProvider {',
  '  abstract versions(): Result<Versions, AppError>;',
  '  abstract later(): Promise<Result<Versions, AppError>>;',
  '}',
  '',
].join('\n');

const PROCESS_ADAPTER = 'export class ProcessAdapter extends RuntimeProvider {}\n';

function S005(location: string, message: string, hint: string) {
  return { code: 'IMAGO-S005', location, message, hint };
}

const COUNT_HINT = 'Cada provider tem exatamente um adapter, em adapters/<biblioteca>.adapter.ts.';
const ABSTRACT_HINT = 'A implementação mora no adapter da pasta adapters/.';
const RESULT_HINT =
  'Falhar faz parte do contrato de uma integração: retorne Result<…, AppError> (ou Promise<Result<…>>).';

describe('providerProblems', () => {
  test('[PROVID-BUS-U01] an abstract provider with one adapter and mocks that extend it passes', () => {
    const project = app({
      'src/main/index.ts': 'export {};\n',
      [PROVIDER]: RUNTIME_PROVIDER,
      [`${FOLDER}/runtime.provider.business.unit.spec.ts`]: 'export {};\n',
      [ADAPTER]: PROCESS_ADAPTER,
      [`${FOLDER}/adapters/process.adapter.business.unit.spec.ts`]: 'export {};\n',
      [MOCK]: 'export class FixedMock extends RuntimeProvider {}\n',
      [`${FOLDER}/mocks/failing.mock.ts`]: 'export class FailingMock extends RuntimeProvider {}\n',
      'src/main/modules/system/services/versions.service.ts':
        'export class VersionsService {\n  execute() {}\n}\n',
    });
    expect(providerProblems(project)).toStrictEqual([]);
  });

  test('[PROVID-BUS-U02] a provider without an adapter, or with two, is reported', () => {
    const project = app({
      [PROVIDER]: RUNTIME_PROVIDER,
      'src/main/shared/providers/clock/clock.provider.ts':
        'export abstract class ClockProvider {}\n',
      'src/main/shared/providers/clock/adapters/system.adapter.ts':
        'export class SystemAdapter extends ClockProvider {}\n',
      'src/main/shared/providers/clock/adapters/fake.adapter.ts':
        'export class FakeAdapter extends ClockProvider {}\n',
    });
    expect(providerProblems(project)).toStrictEqual([
      S005(
        'src/main/shared/providers/clock/clock.provider.ts',
        'O provider tem 2 adapters.',
        COUNT_HINT,
      ),
      S005(PROVIDER, 'O provider tem 0 adapters.', COUNT_HINT),
    ]);
  });

  test('[PROVID-BUS-U03] a provider that is not abstract, or has a concrete method, is reported', () => {
    const project = app({
      [PROVIDER]: [
        'export class RuntimeProvider {',
        '  abstract versions(): Result<Versions, AppError>;',
        '}',
        '',
      ].join('\n'),
      [ADAPTER]: PROCESS_ADAPTER,
      'src/main/shared/providers/clock/clock.provider.ts': [
        'export abstract class ClockProvider {',
        '  readonly name = "clock";',
        '  abstract now(): Result<number, AppError>;',
        '  later(): Result<number, AppError> { return ok(1); }',
        '}',
        '',
      ].join('\n'),
      'src/main/shared/providers/clock/adapters/system.adapter.ts':
        'export class SystemAdapter extends ClockProvider {}\n',
    });
    expect(providerProblems(project)).toStrictEqual([
      S005(
        'src/main/shared/providers/clock/clock.provider.ts',
        'ClockProvider é a interface da integração: classe abstrata, só com métodos abstratos.',
        ABSTRACT_HINT,
      ),
      S005(
        PROVIDER,
        'RuntimeProvider é a interface da integração: classe abstrata, só com métodos abstratos.',
        ABSTRACT_HINT,
      ),
    ]);
  });

  test('[PROVID-BUS-U04] each provider method that does not return Result is reported at its line', () => {
    const project = app({
      [PROVIDER]: [
        'export abstract class RuntimeProvider {',
        '  abstract none();',
        '  abstract text(): string;',
        '  abstract later(): Promise<string>;',
        '  abstract bare(): Promise;',
        '  abstract plural(): Results<string>;',
        '  abstract nested(): Promise<Promise<Result<string, AppError>>>;',
        '  abstract ["computed"](): string;',
        '  abstract wrapped(): Readonly<Result<string, AppError>>;',
        '  abstract fine(): Result<string, AppError>;',
        '}',
        '',
      ].join('\n'),
      [ADAPTER]: PROCESS_ADAPTER,
    });
    expect(providerProblems(project)).toStrictEqual([
      S005(`${PROVIDER}:2`, 'none() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:3`, 'text() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:4`, 'later() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:5`, 'bare() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:6`, 'plural() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:7`, 'nested() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:8`, 'O método() não retorna Result.', RESULT_HINT),
      S005(`${PROVIDER}:9`, 'wrapped() não retorna Result.', RESULT_HINT),
    ]);
  });

  test('[PROVID-BUS-U05] the abstract and the Result problems come together', () => {
    const project = app({
      [PROVIDER]: [
        'export class RuntimeProvider {',
        '  versions(): string { return ""; }',
        '}',
        '',
      ].join('\n'),
      [ADAPTER]: PROCESS_ADAPTER,
    });
    expect(providerProblems(project)).toStrictEqual([
      S005(
        PROVIDER,
        'RuntimeProvider é a interface da integração: classe abstrata, só com métodos abstratos.',
        ABSTRACT_HINT,
      ),
      S005(`${PROVIDER}:2`, 'versions() não retorna Result.', RESULT_HINT),
    ]);
  });

  test('[PROVID-BUS-U06] a provider file without a class is only counted', () => {
    const project = app({
      [PROVIDER]: 'export function runtime(): string {\n  return "";\n}\n',
      [ADAPTER]: PROCESS_ADAPTER,
    });
    expect(providerProblems(project)).toStrictEqual([]);
  });

  test('[PROVID-BUS-U07] an adapter or mock that does not extend the provider of its folder is reported', () => {
    const project = app({
      'src/main/shared/providers/runtime-info/runtime-info.provider.ts':
        'export abstract class RuntimeInfoProvider {}\n',
      'src/main/shared/providers/runtime-info/adapters/process.adapter.ts':
        'export class ProcessAdapter extends RuntimeProvider {}\n',
      'src/main/shared/providers/runtime-info/mocks/fixed.mock.ts':
        'export class FixedMock extends mixin(RuntimeInfoProvider) {}\n',
      'src/main/shared/providers/runtime-info/mocks/plain.mock.ts': 'export class PlainMock {}\n',
      'src/main/shared/providers/runtime-info/mocks/none.mock.ts': 'export const none = 1;\n',
    });
    expect(providerProblems(project)).toStrictEqual([
      S005(
        'src/main/shared/providers/runtime-info/adapters/process.adapter.ts',
        'ProcessAdapter precisa estender RuntimeInfoProvider.',
        'Um adapter implementa o provider da própria pasta: class … extends RuntimeInfoProvider.',
      ),
      S005(
        'src/main/shared/providers/runtime-info/mocks/fixed.mock.ts',
        'FixedMock precisa estender RuntimeInfoProvider.',
        'Um mock implementa o provider da própria pasta: class … extends RuntimeInfoProvider.',
      ),
      S005(
        'src/main/shared/providers/runtime-info/mocks/plain.mock.ts',
        'PlainMock precisa estender RuntimeInfoProvider.',
        'Um mock implementa o provider da própria pasta: class … extends RuntimeInfoProvider.',
      ),
    ]);
  });

  test('[PROVID-BUS-U08] the count comes before the problems of each file', () => {
    const project = app({
      [PROVIDER]: 'export class RuntimeProvider {}\n',
      [MOCK]: 'export class FixedMock {}\n',
    });
    expect(providerProblems(project)).toStrictEqual([
      S005(PROVIDER, 'O provider tem 0 adapters.', COUNT_HINT),
      S005(
        MOCK,
        'FixedMock precisa estender RuntimeProvider.',
        'Um mock implementa o provider da própria pasta: class … extends RuntimeProvider.',
      ),
      S005(
        PROVIDER,
        'RuntimeProvider é a interface da integração: classe abstrata, só com métodos abstratos.',
        ABSTRACT_HINT,
      ),
    ]);
  });
});
