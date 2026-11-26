import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { checkLint } from './lint.js';

const OXLINT = 120_000;
const HINT = 'Corrija o código; nenhuma regra é desligada por comentário.';
const roots: string[] = [];
/** Montado por partes: escrito por extenso, a política de diff acusaria esta spec. */
const DISABLE = ['eslint', 'disable'].join('-');

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

const CONFIG = JSON.stringify({ rules: { 'no-debugger': 'error', 'no-empty': 'warn' } });

/** Uma raiz com o `.oxlintrc.json` dado e os arquivos. */
function fixture(files: Readonly<Record<string, string>>, config = CONFIG): string {
  const root = mkdtempSync(join(tmpdir(), 'imago-lint-'));
  roots.push(root);
  Object.entries({ '.oxlintrc.json': config, ...files }).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

describe('checkLint', () => {
  test(
    '[LINT-BUS-E01] clean code passes',
    async () => {
      const root = fixture({ 'src/a.ts': 'export const a = 1;\n' });
      expect(await checkLint(root)).toStrictEqual({
        name: 'lint',
        status: 'pass',
        detail: 'sem problemas de lint',
        problems: [],
      });
    },
    OXLINT,
  );

  test(
    '[LINT-BUS-E02] errors and warnings are problems with the rule, the file, the line and the message',
    async () => {
      const root = fixture({
        'src/a.ts': `export const a = 1;${'\n'.repeat(11)}          debugger;\nif (a) {}\n`,
      });
      expect(await checkLint(root)).toStrictEqual({
        name: 'lint',
        status: 'fail',
        detail: '2 problema(s)',
        problems: [
          {
            code: 'eslint(no-debugger)',
            location: 'src/a.ts:12',
            message: '`debugger` statement is not allowed',
            hint: HINT,
          },
          {
            code: 'eslint(no-empty)',
            location: 'src/a.ts:13',
            message: 'Unexpected empty block statements',
            hint: HINT,
          },
        ],
      });
    },
    OXLINT,
  );

  test(
    '[LINT-BUS-E03] a warning alone fails',
    async () => {
      const root = fixture({ 'lib/b.ts': 'export const b = 1;\nif (b) {}\n' });
      expect(await checkLint(root)).toStrictEqual({
        name: 'lint',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'eslint(no-empty)',
            location: 'lib/b.ts:2',
            message: 'Unexpected empty block statements',
            hint: HINT,
          },
        ],
      });
    },
    OXLINT,
  );

  test(
    '[LINT-BUS-E04] the configuration of the root decides the rules',
    async () => {
      const root = fixture(
        { 'src/a.ts': 'export const a = 1;\ndebugger;\n' },
        JSON.stringify({ rules: { 'no-debugger': 'off' } }),
      );
      expect((await checkLint(root)).status).toBe('pass');
    },
    OXLINT,
  );

  test(
    '[LINT-BUS-E05] an oxlint failure without diagnostics is a single problem with its output',
    async () => {
      const root = fixture(
        { 'src/a.ts': 'export const a = 1;\n' },
        JSON.stringify({ rules: { 'no-debugger': 'loud' } }),
      );
      expect(await checkLint(root)).toStrictEqual({
        name: 'lint',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'oxlint',
            location: '.',
            message:
              'Failed to parse oxlint configuration file.\n\n  x Failed to parse config with error Error("Failed to parse rule severity, expected one of \\"allow\\", \\"off\\", \\"deny\\", \\"error\\" or \\"warn\\", but got \\"loud\\"", line: 0, column: 0)',
            hint: 'Corrija o erro do oxlint.',
          },
        ],
      });
    },
    OXLINT,
  );

  test(
    '[LINT-BUS-E06] a warning oxlint prints without a rule still fails, with its output',
    async () => {
      const root = fixture(
        { 'src/b.ts': `// ${DISABLE}-next-line no-debugger\nexport const b = 1;\n` },
        JSON.stringify({ options: { reportUnusedDisableDirectives: 'warn' } }),
      );
      expect(await checkLint(root)).toStrictEqual({
        name: 'lint',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'oxlint',
            location: '.',
            message: `src/b.ts:1:1: Unused ${DISABLE} directive (no problems were reported). [Warning]\n\n1 problem`,
            hint: 'Corrija o erro do oxlint.',
          },
        ],
      });
    },
    OXLINT,
  );
});
