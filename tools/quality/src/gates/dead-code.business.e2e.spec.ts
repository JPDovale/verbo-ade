import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { checkDeadCode } from './dead-code.js';

const KNIP = 120_000;
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function write(root: string, files: Readonly<Record<string, string>>): void {
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
}

function manifest(fields: Readonly<Record<string, unknown>>): string {
  return `${JSON.stringify({ version: '0.0.0', private: true, type: 'module', ...fields }, null, 2)}\n`;
}

/** Um app com a mesma forma do Verbo ADE (entradas do Electron, configs, specs, mocks e a ferramenta), sem nada morto. */
function fixture(files: Readonly<Record<string, string>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-knip-'));
  roots.push(root);
  write(root, {
    'package.json': manifest({
      name: 'fixture',
      devDependencies: { '@testing-library/dom': '10.4.0' },
    }),
    'pnpm-workspace.yaml': 'packages:\n  - tools/*\n',
    'electron.vite.config.mts': 'export const electron = {};\n',
    'vitest.config.mts': 'export const tests = {};\n',
    'src/main/index.ts': "import { used } from './a.js';\nused();\n",
    'src/main/a.ts': 'export function used(): void {}\n',
    'src/main/a.spec.ts': "import { fake } from './a.mock.js';\nfake();\n",
    'src/main/a.mock.ts': 'export function fake(): void {}\n',
    'src/preload/index.ts': 'export const preload = 1;\n',
    'src/renderer/src/main.tsx': 'export const view = 1;\n',
    'src/renderer/src/env.d.ts': 'export interface Env {\n  readonly mode: string;\n}\n',
    'tools/quality/package.json': manifest({
      name: '@fixture/quality',
      devDependencies: { vitest: '5.1.1' },
    }),
    'tools/quality/src/entries/cli.ts': "import { tool } from '../tool.js';\ntool();\n",
    'tools/quality/src/tool.ts': 'export function tool(): void {}\n',
    'tools/quality/src/tool.spec.ts':
      "import { test } from 'vitest';\nimport { tool } from './tool.js';\ntest('tool', tool);\n",
    ...files,
  });
  return root;
}

/** Os configs do Knip que sobraram (cada passada escreve o seu em `.quality/cache` durante a execução). */
function knipConfigs(root: string): string[] {
  return readdirSync(join(root, '.quality/cache')).filter((name) => name.endsWith('.json'));
}

function finding(code: string, location: string, message: string, hint: string) {
  return { code, location, message, hint };
}

describe('checkDeadCode', () => {
  test(
    '[DEADCO-BUS-E01] an app where everything is used passes, and the Knip configs are removed',
    async () => {
      const root = fixture();
      expect(await checkDeadCode(root)).toStrictEqual({
        name: 'dead-code',
        status: 'pass',
        detail: 'nenhum arquivo, export ou dependência sem uso',
        problems: [],
      });
      expect(knipConfigs(root)).toStrictEqual([]);
    },
    KNIP,
  );

  test(
    '[DEADCO-BUS-E02] unused files, exports, types, enum members and duplicate exports fail',
    async () => {
      const root = fixture({
        'src/main/index.ts': "import { Color, used } from './a.js';\nused(Color.Red);\n",
        'src/main/a.ts': [
          'export function used(...args: unknown[]): unknown[] {',
          '  return args;',
          '}',
          'export const unused = 1;',
          'export type Unused = string;',
          'export enum Color {',
          '  Red,',
          '  Green,',
          '}',
          'export default used;',
          '',
        ].join('\n'),
        'src/main/orphan.ts': 'export const lost = 1;\n',
        'stray.config.mts': 'export const stray = 1;\n',
        'tools/quality/src/orphan.ts': 'export const lost = 1;\n',
      });
      expect(await checkDeadCode(root)).toStrictEqual({
        name: 'dead-code',
        status: 'fail',
        detail: '8 problema(s)',
        problems: [
          finding(
            'unused-file',
            'stray.config.mts',
            'Nada importa este arquivo.',
            'Apague-o, ou use-o.',
          ),
          finding(
            'unused-file',
            'src/main/orphan.ts',
            'Nada importa este arquivo.',
            'Apague-o, ou use-o.',
          ),
          finding(
            'unused-file',
            'tools/quality/src/orphan.ts',
            'Nada importa este arquivo.',
            'Apague-o, ou use-o.',
          ),
          finding(
            'duplicate-export',
            'src/main/a.ts:1',
            '"used = default" é exportado mais de uma vez.',
            'Exporte uma vez só.',
          ),
          finding(
            'unused-enum-member',
            'src/main/a.ts:8',
            'O membro "Green" não é usado.',
            'Remova-o.',
          ),
          finding(
            'unused-export',
            'src/main/a.ts:4',
            'O export "unused" não é usado.',
            'Tire o export (ou o código).',
          ),
          finding(
            'unused-export',
            'src/main/a.ts:10',
            'O export "default" não é usado.',
            'Tire o export (ou o código).',
          ),
          finding(
            'unused-type',
            'src/main/a.ts:5',
            'O tipo exportado "Unused" não é usado.',
            'Tire o export (ou o tipo).',
          ),
        ],
      });
    },
    KNIP,
  );

  test(
    '[DEADCO-BUS-E03] an export that only a spec uses is dead code, in the app and in the tool',
    async () => {
      const root = fixture({
        'src/main/a.ts': 'export function used(): void {}\nexport const onlySpec = 1;\n',
        'src/main/a.spec.ts':
          "import { fake } from './a.mock.js';\nimport { onlySpec } from './a.js';\nfake(onlySpec);\n",
        'src/main/a.mock.ts': 'export function fake(_value: number): void {}\n',
        'tools/quality/src/tool.ts':
          'export function tool(_value?: number): void {}\nexport const probe = 2;\n',
        'tools/quality/src/tool.spec.ts':
          "import { test } from 'vitest';\nimport { probe, tool } from './tool.js';\ntest('tool', () => tool(probe));\n",
      });
      expect((await checkDeadCode(root)).problems).toStrictEqual([
        finding(
          'unused-export',
          'src/main/a.ts:2',
          'O export "onlySpec" não é usado.',
          'Tire o export (ou o código).',
        ),
        finding(
          'unused-export',
          'tools/quality/src/tool.ts:2',
          'O export "probe" não é usado.',
          'Tire o export (ou o código).',
        ),
      ]);
    },
    KNIP,
  );

  test(
    '[DEADCO-BUS-E04] unused dependencies fail; a devDependency that only a spec uses does not',
    async () => {
      const root = fixture({
        'package.json': manifest({
          name: 'fixture',
          dependencies: { 'unused-dep': '1.0.0' },
          devDependencies: { '@testing-library/dom': '10.4.0', 'lonely-dev': '1.0.0' },
        }),
        'tools/quality/package.json': manifest({
          name: '@fixture/quality',
          devDependencies: { 'spec-dev': '1.0.0', vitest: '5.1.1' },
        }),
        'tools/quality/src/tool.spec.ts':
          "import helper from 'spec-dev';\nimport { test } from 'vitest';\nimport { tool } from './tool.js';\ntest('tool', () => tool(helper()));\n",
      });
      expect((await checkDeadCode(root)).problems).toStrictEqual([
        finding(
          'unused-dependency',
          'package.json:7',
          'A dependência "unused-dep" não é usada.',
          'Remova-a do package.json.',
        ),
        finding(
          'unused-dependency',
          'package.json:11',
          'A dependência de desenvolvimento "lonely-dev" não é usada.',
          'Remova-a do package.json.',
        ),
      ]);
    },
    KNIP,
  );

  test(
    '[DEADCO-BUS-E05] unlisted packages and binaries and unresolved imports fail, specs included',
    async () => {
      const root = fixture({
        'package.json': manifest({
          name: 'fixture',
          scripts: { start: 'ghostbin --flag' },
          devDependencies: { '@testing-library/dom': '10.4.0' },
        }),
        'src/main/index.ts':
          "import pad from 'left-pad';\nimport { used } from './a.js';\nimport './missing.js';\nused();\npad();\n",
        'tools/quality/src/tool.spec.ts':
          "import { test } from 'vitest';\nimport { tool } from './tool.js';\nimport ghost from 'ghost-lib';\ntest('tool', () => tool(ghost()));\n",
      });
      expect((await checkDeadCode(root)).problems).toStrictEqual([
        finding(
          'unlisted-dependency',
          'src/main/index.ts:1',
          '"left-pad" é usado mas não está no package.json.',
          'Declare-o no package.json (versão exata).',
        ),
        finding(
          'unresolved-import',
          'src/main/index.ts:3',
          'O import "./missing.js" não resolve.',
          'Corrija o caminho.',
        ),
        finding(
          'unlisted-dependency',
          'tools/quality/src/tool.spec.ts:3',
          '"ghost-lib" é usado mas não está no package.json.',
          'Declare-o no package.json (versão exata).',
        ),
        finding(
          'unlisted-binary',
          'package.json',
          'O binário "ghostbin" é usado mas nenhuma dependência o fornece.',
          'Declare o pacote que o fornece.',
        ),
      ]);
    },
    KNIP,
  );

  test(
    '[DEADCO-BUS-E06] a Knip failure is an error, and the configs are removed anyway',
    async () => {
      const root = fixture({ 'package.json': '{nope' });
      await expect(checkDeadCode(root)).rejects.toThrow(
        new Error(
          `O Knip falhou:\nConfiguration file load error? Visit https://knip.dev/reference/known-issues\nERROR: Error parsing ${root}/package.json \nReason: Expected property name or '}' in JSON at position 1 (line 1 column 2)`,
        ),
      );
      expect(knipConfigs(root)).toStrictEqual([]);
    },
    KNIP,
  );
});
