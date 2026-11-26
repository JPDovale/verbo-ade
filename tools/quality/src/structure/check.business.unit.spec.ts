import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { Manifest } from '../shared/manifest.js';
import { structureProblems } from './check.js';

const MANIFEST: Manifest = {
  version: 1,
  app: {
    entries: {
      'src/main/index.ts': 'A montagem do processo principal.',
      'src/preload/index.ts': 'A ponte do preload.',
      'src/renderer/src/main.tsx': 'A entrada do renderer.',
    },
    folders: {
      'shared/kernel': { role: 'kernel', description: 'O que todo processo usa.' },
      'shared/contracts': { role: 'contract', description: 'Os contratos do IPC.' },
      'shared/bridge': { role: 'bridge', description: 'Os contratos expostos.' },
      'main/shared/config': { role: 'config', description: 'As variáveis de ambiente.' },
      'main/shared/providers/*': { role: 'provider', description: 'As interfaces.' },
      'main/shared/providers/*/adapters': { role: 'adapter', description: 'As integrações.' },
      'main/shared/providers/*/mocks': { role: 'mock', description: 'Os dublês.' },
      'main/modules/*/handlers': { role: 'handler', description: 'As entradas do IPC.' },
      'main/modules/*/services': { role: 'service', description: 'Os casos de uso.' },
      'renderer/src/assets': { role: 'asset', description: 'Estilos e imagens.' },
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks.' },
    },
    packages: { shared: ['zod'], main: ['zod'], preload: ['electron'], renderer: ['react'] },
  },
  tools: { demo: { folders: { cli: 'Os comandos.', 'shared/config': 'O ambiente.' } } },
};

const RESULT = "import { ok, type Result } from '../../../../../shared/kernel/result';";
const PROVIDERS = 'src/main/shared/providers/runtime';
const SERVICES = 'src/main/modules/system/services';
const MODULES = 'src/renderer/src/modules';

const APP: Readonly<Record<string, string>> = {
  'src/main/index.ts': [
    "import { app } from 'electron';",
    "import { VersionsHandler } from './modules/system/handlers/versions.handler';",
    "import { VersionsService } from './modules/system/services/versions.service';",
    "import { ProcessAdapter } from './shared/providers/runtime/adapters/process.adapter';",
    'export const runtime = new ProcessAdapter(process.versions);',
    'export const handler = new VersionsHandler(new VersionsService(runtime));',
    'export const started = [app, Date.now()];',
  ].join('\n'),
  'src/preload/index.ts': [
    "import { contextBridge } from 'electron';",
    "import { imagoContracts } from '../shared/bridge/imago.bridge';",
    "contextBridge.exposeInMainWorld('imago', imagoContracts);",
  ].join('\n'),
  'src/shared/kernel/result.ts': [
    'export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };',
    'export function ok<T>(value: T): Result<T, never> {',
    '  return { ok: true, value };',
    '}',
  ].join('\n'),
  'src/shared/kernel/contract.ts':
    'export function defineContract<S>(namespace: string, schemas: S): S {\n  return schemas;\n}',
  'src/shared/contracts/system.contract.ts': [
    "import { z } from 'zod';",
    "import { defineContract } from '../kernel/contract';",
    "export const systemContract = defineContract('system', {",
    '  versions: { input: z.strictObject({}), output: z.string() },',
    '});',
  ].join('\n'),
  'src/shared/bridge/imago.bridge.ts': [
    "import { systemContract } from '../contracts/system.contract';",
    'export const imagoContracts = { system: systemContract };',
  ].join('\n'),
  'src/main/shared/config/env.ts':
    'export function readEnv(source = process.env) {\n  return source;\n}',
  [`${PROVIDERS}/runtime.provider.ts`]: [
    "import type { Result } from '../../../../shared/kernel/result';",
    'export abstract class RuntimeProvider {',
    '  abstract versions(): Result<string, string>;',
    '}',
  ].join('\n'),
  [`${PROVIDERS}/adapters/process.adapter.ts`]: [
    RESULT,
    "import { RuntimeProvider } from '../runtime.provider';",
    'export class ProcessAdapter extends RuntimeProvider {',
    '  constructor(private readonly reported: Record<string, string>) { super(); }',
    '  override versions(): Result<string, string> { return ok(String(Date.now())); }',
    '}',
  ].join('\n'),
  [`${PROVIDERS}/mocks/fixed.mock.ts`]: [
    RESULT,
    "import { RuntimeProvider } from '../runtime.provider';",
    'export class FixedMock extends RuntimeProvider {',
    "  override versions(): Result<string, string> { return ok('1'); }",
    '}',
  ].join('\n'),
  [`${SERVICES}/versions.service.ts`]: [
    "import type { Result } from '../../../../shared/kernel/result';",
    "import type { RuntimeProvider } from '../../../shared/providers/runtime/runtime.provider';",
    'export class VersionsService {',
    '  constructor(private readonly runtime: RuntimeProvider) {}',
    '  execute(): Result<string, string> { return this.runtime.versions(); }',
    '}',
  ].join('\n'),
  [`${SERVICES}/versions.service.business.unit.spec.ts`]: 'let a = Date.now();',
  'src/main/modules/system/handlers/versions.handler.ts': [
    "import { systemContract } from '../../../../shared/contracts/system.contract';",
    "import type { VersionsService } from '../services/versions.service';",
    'export class VersionsHandler {',
    '  readonly contract = systemContract.versions;',
    '  constructor(private readonly service: VersionsService) {}',
    '  handle() { return Promise.resolve(this.service.execute()); }',
    '}',
  ].join('\n'),
  'src/renderer/src/main.tsx': [
    "import './assets/main.css';",
    "import { WelcomeView } from './modules/home/views/welcome.view';",
    'export const page = <WelcomeView />;',
  ].join('\n'),
  'src/renderer/src/assets/main.css': 'body {}',
  [`${MODULES}/system/hooks/use-versions.hook.ts`]: [
    "import { useState } from 'react';",
    'export function useVersions(): string {',
    "  const [state, setState] = useState('');",
    '  void window.imago.system.versions({}).then(setState);',
    '  return state;',
    '}',
  ].join('\n'),
  [`${MODULES}/system/components/versions.component.tsx`]: [
    "import { useVersions } from '../hooks/use-versions.hook';",
    'export function VersionsComponent() {',
    '  return <p>{useVersions()}{Date.now()}</p>;',
    '}',
  ].join('\n'),
  [`${MODULES}/home/views/welcome.view.tsx`]: [
    "import { VersionsComponent } from '../../system/components/versions.component';",
    'export function WelcomeView() {',
    '  return <VersionsComponent />;',
    '}',
  ].join('\n'),
  'tools/demo/src/cli/main.ts':
    "import { readEnv } from '../shared/config/env.js';\nexport const env = readEnv();",
  'tools/demo/src/cli/main.business.unit.spec.ts': 'let a = process.env;',
  'tools/demo/src/shared/config/env.ts':
    "export function readEnv() {\n  return process.env['X'];\n}",
};

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function check(extra: Readonly<Record<string, string>>, manifest: Manifest = MANIFEST) {
  const root = mkdtempSync(join(tmpdir(), 'imago-check-'));
  roots.push(root);
  Object.entries({ ...APP, ...extra }).forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), `${code}\n`);
  });
  return structureProblems(root, manifest);
}

function found(code: string, location: string, message: string, hint: string) {
  return { code, location, message, hint };
}

const PURITY_HINT =
  'Injete um provider (Clock, IdGenerator, Scheduler) para o código ser determinístico nos testes.';
const STATE_HINT = 'Use const (com valor imutável) ou passe o estado por parâmetro.';
const ELSE_HINT = 'Use retornos antecipados, um mapa (objeto/Map) ou funções separadas.';
const CYCLE_HINT =
  'Quebre o ciclo: o que os dois usam desce para um arquivo que nenhum deles importa de volta.';

function clock(location: string) {
  return found(
    'IMAGO-S011',
    location,
    'Date.now(): relógio, aleatoriedade ou timer lido direto.',
    PURITY_HINT,
  );
}

function named(file: string) {
  return found(
    'IMAGO-S002',
    file,
    'Nome fora de kebab-case, ou repetindo a pasta.',
    'Renomeie em kebab-case, sem repetir o nome da pasta.',
  );
}

describe('structureProblems', () => {
  test('[CHECK-BUS-U01] an app and a tool that follow every rule have no problem', () => {
    expect(check({})).toStrictEqual([]);
  });

  test('[CHECK-BUS-U02] the app rules run in order: files, imports, roles, each source, cycles, window', () => {
    const service = `${SERVICES}/clock.service.ts`;
    const problems = check({
      [service]: [
        'let calls = 0;',
        'export class ClockService {',
        '  execute(): number {',
        '    if (calls > 1) return 1;',
        '    else if (calls > 2) return 2;',
        "    return Date.now() + Number(process.env['X']);",
        '  }',
        '}',
      ].join('\n'),
      'src/shared/kernel/a.ts': "import { b } from './b';\nexport const a = b;",
      'src/shared/kernel/b.ts': "import { a } from './a';\nexport const b = a;",
      [`${MODULES}/home/views/welcome.view.tsx`]:
        'export function WelcomeView() {\n  return window.imago;\n}',
    });
    expect(problems).toStrictEqual([
      found(
        'IMAGO-S005',
        `${service}:6`,
        'service (main) lê a global "process".',
        'O processo do Node só é lido num adapter (injetado pela montagem em src/main/index.ts).',
      ),
      found(
        'IMAGO-S009',
        `${service}:1`,
        'let no nível do módulo: estado que sobrevive entre chamadas.',
        STATE_HINT,
      ),
      found(
        'IMAGO-S010',
        `${service}:6`,
        'process.env lido fora da configuração.',
        'Declare a variável (com schema zod) em src/main/shared/config/env.ts e use o valor validado.',
      ),
      found('IMAGO-S012', `${service}:4`, 'Cadeia de else if.', ELSE_HINT),
      clock(`${service}:6`),
      found(
        'IMAGO-S012',
        'src/shared/kernel/a.ts',
        'Ciclo de imports: src/shared/kernel/a.ts → src/shared/kernel/b.ts → src/shared/kernel/a.ts.',
        CYCLE_HINT,
      ),
      found(
        'IMAGO-S013',
        `${MODULES}/home/views/welcome.view.tsx:2`,
        'window.imago usado fora de um hook.',
        'Chame a ponte num hook (renderer/src/modules/<módulo>/hooks) e use o hook aqui.',
      ),
    ]);
  });

  test('[CHECK-BUS-U03] the clock is forbidden in shared and main, but not in adapters, entries, renderer or specs', () => {
    const problems = check({
      'src/shared/kernel/time.ts': 'export const now = Date.now();',
      'src/main/stray.ts': 'export const now = Date.now();',
    });
    expect(problems).toStrictEqual([
      found(
        'IMAGO-S001',
        'src/main/stray.ts',
        'A pasta src/main não está declarada em .imago/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
      clock('src/main/stray.ts:1'),
      clock('src/shared/kernel/time.ts:1'),
    ]);
  });

  test('[CHECK-BUS-U04] every tool file lives in a declared folder, and every declared folder has a file', () => {
    const manifest: Manifest = {
      ...MANIFEST,
      tools: { demo: { folders: { ...MANIFEST.tools['demo']?.folders, diff: 'A política.' } } },
    };
    const problems = check(
      { 'tools/demo/src/gates/run.ts': 'export {};', 'tools/demo/src/index.ts': 'export {};' },
      manifest,
    );
    const undeclared = (file: string) =>
      found(
        'IMAGO-S001',
        file,
        'A pasta não está declarada em .imago/quality.json (tools).',
        'Mova o arquivo para uma pasta declarada, ou declare a pasta com uma frase.',
      );
    expect(problems).toStrictEqual([
      undeclared('tools/demo/src/gates/run.ts'),
      undeclared('tools/demo/src/index.ts'),
      found(
        'IMAGO-S001',
        '.imago/quality.json',
        'A pasta tools/demo/src/diff está declarada, mas não existe arquivo nela.',
        'Remova a declaração, ou crie o arquivo.',
      ),
    ]);
  });

  test('[CHECK-BUS-U05] a tool file outside kebab-case, or repeating its folder, is reported', () => {
    const manifest: Manifest = {
      ...MANIFEST,
      tools: { demo: { folders: { ...MANIFEST.tools['demo']?.folders, Gates: 'Pasta torta.' } } },
    };
    const problems = check(
      {
        'tools/demo/src/cli/Run.ts': 'export {};',
        'tools/demo/src/cli/cli-run.ts': 'export {};',
        'tools/demo/src/cli/run-cli.ts': 'export {};',
        'tools/demo/src/cli/clipboard.ts': 'export {};',
        'tools/demo/src/cli/run-cli-fast.ts': 'export {};',
        'tools/demo/src/Gates/run.ts': 'export {};',
      },
      manifest,
    );
    expect(problems).toStrictEqual([
      named('tools/demo/src/Gates/run.ts'),
      named('tools/demo/src/cli/Run.ts'),
      named('tools/demo/src/cli/cli-run.ts'),
      named('tools/demo/src/cli/run-cli.ts'),
    ]);
  });

  test('[CHECK-BUS-U06] state, environment, else if and cycles of a tool are located inside it', () => {
    const problems = check({
      'tools/demo/src/cli/a.ts': [
        "import { b } from './b.js';",
        'let calls = 0;',
        'export function a(x: number) {',
        '  if (x) return b;',
        '  else if (calls) return process.env;',
        '  return Date.now();',
        '}',
      ].join('\n'),
      'tools/demo/src/cli/b.ts': "import { a } from './a.js';\nexport const b = a;",
    });
    expect(problems).toStrictEqual([
      found(
        'IMAGO-S009',
        'tools/demo/src/cli/a.ts:2',
        'let no nível do módulo: estado que sobrevive entre chamadas.',
        STATE_HINT,
      ),
      found(
        'IMAGO-S010',
        'tools/demo/src/cli/a.ts:5',
        'process.env lido fora da configuração.',
        'Declare a variável (com schema zod) em src/shared/config/env.ts e use o valor validado.',
      ),
      found('IMAGO-S012', 'tools/demo/src/cli/a.ts:4', 'Cadeia de else if.', ELSE_HINT),
      found(
        'IMAGO-S012',
        'tools/demo/src/cli/a.ts',
        'Ciclo de imports: src/cli/a.ts → src/cli/b.ts → src/cli/a.ts.',
        CYCLE_HINT,
      ),
    ]);
  });

  test('[CHECK-BUS-U07] app problems come first, then each declared tool', () => {
    const manifest: Manifest = {
      ...MANIFEST,
      tools: { ...MANIFEST.tools, other: { folders: { cli: 'Os comandos.' } } },
    };
    const problems = check(
      {
        'src/main/stray.ts': 'export {};',
        'tools/other/src/cli/run.ts': 'let a = 1;',
        'tools/demo/src/cli/run.ts': 'let a = 1;',
      },
      manifest,
    );
    const state = (location: string) =>
      found(
        'IMAGO-S009',
        location,
        'let no nível do módulo: estado que sobrevive entre chamadas.',
        STATE_HINT,
      );
    expect(problems).toStrictEqual([
      found(
        'IMAGO-S001',
        'src/main/stray.ts',
        'A pasta src/main não está declarada em .imago/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
      state('tools/demo/src/cli/run.ts:1'),
      state('tools/other/src/cli/run.ts:1'),
    ]);
  });
});
