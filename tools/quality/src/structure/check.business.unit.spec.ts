import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
      'renderer/src/design-system': { role: 'tokens', description: 'Os tokens do tema.' },
      'renderer/src/design-system/primitives': {
        role: 'primitive',
        description: 'O HTML e o estilo.',
      },
      'renderer/src/modules/*/views': { role: 'view', description: 'As telas.' },
      'renderer/src/modules/*/components': { role: 'component', description: 'Os pedaços.' },
      'renderer/src/modules/*/hooks': { role: 'hook', description: 'Os hooks.' },
    },
    packages: {
      shared: ['zod'],
      main: ['zod'],
      preload: ['electron'],
      renderer: ['react'],
      primitives: [],
    },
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
    "import { verboContracts } from '../shared/bridge/verbo.bridge';",
    "contextBridge.exposeInMainWorld('verbo', verboContracts);",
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
  'src/shared/bridge/verbo.bridge.ts': [
    "import { systemContract } from '../contracts/system.contract';",
    'export const verboContracts = { system: systemContract };',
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
    "import './design-system/tokens.css';",
    "import { WelcomeView } from './modules/home/views/welcome.view';",
    'export const page = <WelcomeView />;',
  ].join('\n'),
  'src/renderer/src/assets/logo.svg': '<svg />',
  'src/renderer/src/design-system/tokens.css':
    "@import 'tailwindcss';\n@theme {\n  --color-*: initial;\n  --color-ink: #24201c;\n}",
  'src/renderer/src/design-system/primitives/text.primitive.tsx': [
    'export function Text({ children }: { children: string }) {',
    '  return <p className="text-ink">{children}</p>;',
    '}',
  ].join('\n'),
  [`${MODULES}/system/hooks/use-versions.hook.ts`]: [
    "import { useState } from 'react';",
    'export function useVersions(): string {',
    "  const [state, setState] = useState('');",
    '  void window.verbo.system.versions({}).then(setState);',
    '  return state + String(Date.now());',
    '}',
  ].join('\n'),
  [`${MODULES}/system/components/versions.component.tsx`]: [
    "import { Text } from '../../../design-system/primitives/text.primitive';",
    "import { useVersions } from '../hooks/use-versions.hook';",
    'export function VersionsComponent() {',
    '  return <Text>{useVersions()}</Text>;',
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

/** Dentro do repositório: o `@import 'tailwindcss'` do tokens.css resolve no node_modules da raiz. */
const FIXTURES = join(import.meta.dirname, '../../.quality');

function check(extra: Readonly<Record<string, string>>, manifest: Manifest = MANIFEST) {
  // A mutação roda numa cópia do pacote sem o .quality: a pasta das fixtures nasce aqui.
  mkdirSync(FIXTURES, { recursive: true });
  const root = mkdtempSync(join(FIXTURES, 'fixture-check-'));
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
    'VERBO-S011',
    location,
    'Date.now(): relógio, aleatoriedade ou timer lido direto.',
    PURITY_HINT,
  );
}

function named(file: string) {
  return found(
    'VERBO-S002',
    file,
    'Nome fora de kebab-case, ou repetindo a pasta.',
    'Renomeie em kebab-case, sem repetir o nome da pasta.',
  );
}

describe('structureProblems', () => {
  test('[CHECK-BUS-U01] an app and a tool that follow every rule have no problem', async () => {
    expect(await check({})).toStrictEqual([]);
  });

  test('[CHECK-BUS-U02] the app rules run in order: design, files, imports, roles, each source, cycles, window', async () => {
    const service = `${SERVICES}/clock.service.ts`;
    const problems = await check({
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
        'export function WelcomeView() {\n  return window.verbo;\n}',
    });
    expect(problems).toStrictEqual([
      found(
        'VERBO-S018',
        `${MODULES}/home/views/welcome.view.tsx:2`,
        'window no render.',
        'O render só transforma props e estado: leia isso num efeito (useEffect) ou num handler de evento, ou num hook.',
      ),
      found(
        'VERBO-S005',
        `${service}:6`,
        'service (main) lê a global "process".',
        'O processo do Node só é lido num adapter (injetado pela montagem em src/main/index.ts).',
      ),
      found(
        'VERBO-S009',
        `${service}:1`,
        'let no nível do módulo: estado que sobrevive entre chamadas.',
        STATE_HINT,
      ),
      found(
        'VERBO-S010',
        `${service}:6`,
        'process.env lido fora da configuração.',
        'Declare a variável (com schema zod) em src/main/shared/config/env.ts e use o valor validado.',
      ),
      found('VERBO-S012', `${service}:4`, 'Cadeia de else if.', ELSE_HINT),
      clock(`${service}:6`),
      found(
        'VERBO-S012',
        'src/shared/kernel/a.ts',
        'Ciclo de imports: src/shared/kernel/a.ts → src/shared/kernel/b.ts → src/shared/kernel/a.ts.',
        CYCLE_HINT,
      ),
      found(
        'VERBO-S013',
        `${MODULES}/home/views/welcome.view.tsx:2`,
        'window.verbo usado fora de um hook.',
        'Chame a ponte num hook (renderer/src/modules/<módulo>/hooks) e use o hook aqui.',
      ),
    ]);
  });

  test('[CHECK-BUS-U03] the clock is forbidden in shared and main, but not in adapters, entries, renderer or specs', async () => {
    const problems = await check({
      'src/shared/kernel/time.ts': 'export const now = Date.now();',
      'src/main/stray.ts': 'export const now = Date.now();',
    });
    expect(problems).toStrictEqual([
      found(
        'VERBO-S001',
        'src/main/stray.ts',
        'A pasta src/main não está declarada em .quality/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
      clock('src/main/stray.ts:1'),
      clock('src/shared/kernel/time.ts:1'),
    ]);
  });

  test('[CHECK-BUS-U04] every tool file lives in a declared folder, and every declared folder has a file', async () => {
    const manifest: Manifest = {
      ...MANIFEST,
      tools: { demo: { folders: { ...MANIFEST.tools['demo']?.folders, diff: 'A política.' } } },
    };
    const problems = await check(
      { 'tools/demo/src/gates/run.ts': 'export {};', 'tools/demo/src/index.ts': 'export {};' },
      manifest,
    );
    const undeclared = (file: string) =>
      found(
        'VERBO-S001',
        file,
        'A pasta não está declarada em .quality/quality.json (tools).',
        'Mova o arquivo para uma pasta declarada, ou declare a pasta com uma frase.',
      );
    expect(problems).toStrictEqual([
      undeclared('tools/demo/src/gates/run.ts'),
      undeclared('tools/demo/src/index.ts'),
      found(
        'VERBO-S001',
        '.quality/quality.json',
        'A pasta tools/demo/src/diff está declarada, mas não existe arquivo nela.',
        'Remova a declaração, ou crie o arquivo.',
      ),
    ]);
  });

  test('[CHECK-BUS-U05] a tool file outside kebab-case, or repeating its folder, is reported', async () => {
    const manifest: Manifest = {
      ...MANIFEST,
      tools: { demo: { folders: { ...MANIFEST.tools['demo']?.folders, Gates: 'Pasta torta.' } } },
    };
    const problems = await check(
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

  test('[CHECK-BUS-U06] state, environment, else if and cycles of a tool are located inside it', async () => {
    const problems = await check({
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
        'VERBO-S009',
        'tools/demo/src/cli/a.ts:2',
        'let no nível do módulo: estado que sobrevive entre chamadas.',
        STATE_HINT,
      ),
      found(
        'VERBO-S010',
        'tools/demo/src/cli/a.ts:5',
        'process.env lido fora da configuração.',
        'Declare a variável (com schema zod) em src/shared/config/env.ts e use o valor validado.',
      ),
      found('VERBO-S012', 'tools/demo/src/cli/a.ts:4', 'Cadeia de else if.', ELSE_HINT),
      found(
        'VERBO-S012',
        'tools/demo/src/cli/a.ts',
        'Ciclo de imports: src/cli/a.ts → src/cli/b.ts → src/cli/a.ts.',
        CYCLE_HINT,
      ),
    ]);
  });

  test('[CHECK-BUS-U07] app problems come first, then each declared tool', async () => {
    const manifest: Manifest = {
      ...MANIFEST,
      tools: { ...MANIFEST.tools, other: { folders: { cli: 'Os comandos.' } } },
    };
    const problems = await check(
      {
        'src/main/stray.ts': 'export {};',
        'tools/other/src/cli/run.ts': 'let a = 1;',
        'tools/demo/src/cli/run.ts': 'let a = 1;',
      },
      manifest,
    );
    const state = (location: string) =>
      found(
        'VERBO-S009',
        location,
        'let no nível do módulo: estado que sobrevive entre chamadas.',
        STATE_HINT,
      );
    expect(problems).toStrictEqual([
      found(
        'VERBO-S001',
        'src/main/stray.ts',
        'A pasta src/main não está declarada em .quality/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
      state('tools/demo/src/cli/run.ts:1'),
      state('tools/other/src/cli/run.ts:1'),
    ]);
  });

  test('[CHECK-BUS-U08] the design system rules come first: markup and render, then the Tailwind classes', async () => {
    const primitive = 'src/renderer/src/design-system/primitives/text.primitive.tsx';
    const component = `${MODULES}/system/components/versions.component.tsx`;
    const problems = await check({
      [primitive]: [
        'export function Text({ children }: { children: string }) {',
        '  return <p className="bg-red-500">{children}</p>;',
        '}',
      ].join('\n'),
      [component]: [
        "import { useVersions } from '../hooks/use-versions.hook';",
        'export function VersionsComponent() {',
        '  return <p>{useVersions()}</p>;',
        '}',
      ].join('\n'),
      'src/main/stray.ts': 'export {};',
    });
    expect(problems).toStrictEqual([
      found(
        'VERBO-S014',
        `${component}:3`,
        'o elemento <p> fora de uma primitive.',
        'HTML e estilo só nas primitives (design-system/primitives): use uma primitive (Stack, Text, Image…) ou um pattern, ou crie a primitive que falta.',
      ),
      found(
        'VERBO-S017',
        `${primitive}:2`,
        'O Tailwind não gera a classe bg-red-500 com os tokens do tema.',
        'Corrija a classe, ou declare o token que falta em tokens.css (@theme).',
      ),
      found(
        'VERBO-S001',
        'src/main/stray.ts',
        'A pasta src/main não está declarada em .quality/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
    ]);
  });

  test('[CHECK-BUS-U09] the palette comes right after the Tailwind classes, before the file rules', async () => {
    const primitive = 'src/renderer/src/design-system/primitives/text.primitive.tsx';
    const problems = await check({
      [primitive]: [
        'export function Text({ children }: { children: string }) {',
        '  return <p className="bg-red-500" title="#123456">{children}</p>;',
        '}',
      ].join('\n'),
      'src/main/stray.ts': 'export {};',
    });
    expect(problems).toStrictEqual([
      found(
        'VERBO-S017',
        `${primitive}:2`,
        'O Tailwind não gera a classe bg-red-500 com os tokens do tema.',
        'Corrija a classe, ou declare o token que falta em tokens.css (@theme).',
      ),
      found(
        'VERBO-S020',
        `${primitive}:2`,
        'Cor fora da paleta: #123456.',
        'Toda cor vem da paleta (tokens.css, @theme): use a classe do token (bg-surface, text-muted…) ou var(--color-…), nunca uma cor escrita à mão.',
      ),
      found(
        'VERBO-S001',
        'src/main/stray.ts',
        'A pasta src/main não está declarada em .quality/quality.json.',
        'Mova o arquivo para uma pasta declarada (com o papel certo), ou declare a pasta com uma frase dizendo o que mora nela.',
      ),
    ]);
  });

  test('[CHECK-BUS-U10] the server reads process.env only in its own env file, and its code is pure', async () => {
    const problems = await check({
      'src/server/shared/config/env.ts': 'export const env = process.env;',
      'src/server/stray.ts': "export const now = Date.now() + Number(process.env['X']);",
    });
    expect(problems.map(({ code, location }) => `${code} ${location}`)).toStrictEqual([
      'VERBO-S001 src/server/shared/config/env.ts',
      'VERBO-S001 src/server/stray.ts',
      'VERBO-S005 src/server/shared/config/env.ts:1',
      'VERBO-S005 src/server/stray.ts:1',
      'VERBO-S010 src/server/stray.ts:1',
      'VERBO-S011 src/server/stray.ts:1',
    ]);
    expect(problems[4]?.hint).toBe(
      'Declare a variável (com schema zod) em src/server/shared/config/env.ts e use o valor validado.',
    );
  });
});
