import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { checkDuplication } from './duplication.js';

const JSCPD = 120_000;
const HINT = 'Reaproveite o código que já existe (uma função, um tipo) em vez de copiá-lo.';
const roots: string[] = [];
const savedTmp = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => key === 'TMPDIR'),
);

afterEach(() => {
  Reflect.deleteProperty(process.env, 'TMPDIR');
  Object.assign(process.env, savedTmp);
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Onze linhas com bem mais de 70 tokens. */
const BLOCK = [
  'export function total(items: readonly number[], factor: number): number {',
  '  const doubled = items.map((item) => item * factor);',
  '  const filtered = doubled.filter((item) => item > 10);',
  '  const summed = filtered.reduce((sum, item) => sum + item, 0);',
  '  const average = summed / Math.max(filtered.length, 1);',
  '  const rounded = Math.round(average * 100) / 100;',
  '  const clamped = Math.min(Math.max(rounded, 0), 1000);',
  "  const label = 'total: ' + String(clamped) + ' of ' + String(items.length);",
  '  globalThis.reportError(label);',
  '  return clamped;',
  '}',
];
const CODE = `${BLOCK.join('\n')}\n`;
/** O mesmo bloco duas linhas abaixo. */
const SHIFTED = `export const x = 1;\nexport const y = 2;\n${CODE}`;

function fixture(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-duplication-'));
  roots.push(root);
  Object.entries(files).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

describe('checkDuplication', () => {
  test(
    '[DUPLIC-BUS-E01] code without repeated blocks passes, and missing dirs are skipped',
    async () => {
      const root = fixture({ 'src/a.ts': CODE, 'lib/b.ts': 'export const b = 1;\n' });
      expect(await checkDuplication(root, ['src', 'lib', 'missing'])).toStrictEqual({
        name: 'duplication',
        status: 'pass',
        detail: 'nenhum bloco de 10+ linhas repetido',
        problems: [],
      });
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E02] a repeated block is a problem pointing at both copies',
    async () => {
      const root = fixture({ 'src/a.ts': CODE, 'lib/b.ts': SHIFTED });
      expect(await checkDuplication(root, ['src', 'missing', 'lib'])).toStrictEqual({
        name: 'duplication',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'duplicate',
            location: 'lib/b.ts:3',
            message: 'As linhas 3-13 repetem src/a.ts:1-11 (11 linhas).',
            hint: HINT,
          },
        ],
      });
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E03] a repeated block shorter than 10 lines is not duplication',
    async () => {
      const short = `${BLOCK.slice(0, 9).join('\n')}\n`;
      const root = fixture({ 'src/a.ts': short, 'src/b.ts': `// outro\n${short}` });
      expect((await checkDuplication(root, ['src'])).problems).toStrictEqual([]);
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E04] a repeated block of 10 lines with fewer than 70 tokens is not duplication',
    async () => {
      const sparse = Array.from({ length: 10 }, (_, index) => `export const v${index} = ${index};`);
      const content = `${sparse.join('\n')}\n`;
      const root = fixture({ 'src/a.ts': content, 'src/b.ts': content });
      expect((await checkDuplication(root, ['src'])).problems).toStrictEqual([]);
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E05] specs, mocks, node_modules and dist are left out',
    async () => {
      const root = fixture({
        'src/a.ts': CODE,
        'src/a.spec.ts': CODE,
        'src/b.spec.tsx': CODE,
        'src/c.mock.ts': CODE,
        'src/node_modules/pkg/index.ts': CODE,
        'src/dist/a.ts': CODE,
      });
      expect((await checkDuplication(root, ['src'])).problems).toStrictEqual([]);
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E06] TSX files are checked; JavaScript files are not',
    async () => {
      const root = fixture({
        'src/a.tsx': CODE,
        'view/b.tsx': SHIFTED,
        'js/a.js': BLOCK.join('\n').replace(/: (number|readonly number\[\])/g, ''),
        'js/b.js': BLOCK.join('\n').replace(/: (number|readonly number\[\])/g, ''),
      });
      expect((await checkDuplication(root, ['src', 'view', 'js'])).problems).toStrictEqual([
        {
          code: 'duplicate',
          location: 'src/a.tsx:1',
          message: 'As linhas 1-11 repetem view/b.tsx:3-13 (11 linhas).',
          hint: HINT,
        },
      ]);
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E07] only the given dirs are checked',
    async () => {
      const root = fixture({ 'src/a.ts': CODE, 'other/b.ts': SHIFTED });
      expect((await checkDuplication(root, ['src'])).problems).toStrictEqual([]);
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E08] the jscpd report is removed after the check',
    async () => {
      const root = fixture({ 'src/a.ts': CODE, 'src/b.ts': SHIFTED, 'tmp/.keep': '' });
      process.env['TMPDIR'] = join(root, 'tmp');
      expect((await checkDuplication(root, ['src'])).status).toBe('fail');
      expect(readdirSync(join(root, 'tmp'))).toStrictEqual(['.keep']);
    },
    JSCPD,
  );

  test(
    '[DUPLIC-BUS-E09] the same imports in two files are not duplication, the same logic still is',
    async () => {
      const imports = [
        "import type { AppError } from '../kernel/error';",
        "import { fail, ok, type Result } from '../kernel/result';",
        'import type {',
        '  AccountEnvironment,',
        '  Question,',
        '  SignInStatus,',
        "} from '../schemas/connection.schema';",
        "import { isolatedEnv, signIn, type CommandRunner } from '../kernel/command';",
        "import { createRequire } from 'node:module';",
        "import { dirname, join } from 'node:path';",
        "import { fileURLToPath } from 'node:url';",
        '',
      ].join('\n');
      const onlyImports = fixture({
        'src/a.ts': `${imports}export const a = 1;\n`,
        'src/b.ts': `${imports}export const b = 2;\n`,
      });
      expect((await checkDuplication(onlyImports, ['src'])).status).toBe('pass');
      const sameLogic = fixture({
        'src/a.ts': `${imports}${CODE}`,
        'src/b.ts': `${imports}${CODE}`,
      });
      expect((await checkDuplication(sameLogic, ['src'])).status).toBe('fail');
    },
    JSCPD,
  );
});
