import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { checkFormat, writeFormat } from './format.js';

const PRETTIER = 120_000;
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/**
 * Uma raiz com o `.prettierrc.json` (aspas simples) e os arquivos dados. Como no Verbo ADE, o
 * `.prettierignore` deixa de fora o cache do próprio Prettier (`.quality/cache`).
 */
function fixture(
  files: Readonly<Record<string, string>>,
  config = '{ "singleQuote": true }\n',
): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-format-'));
  roots.push(root);
  Object.entries({
    '.prettierrc.json': config,
    '.prettierignore': '.quality/cache\n',
    ...files,
  }).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

function unformatted(file: string) {
  return {
    code: 'format',
    location: file,
    message: 'O arquivo não está formatado.',
    hint: 'Rode `pnpm format`.',
  };
}

describe('checkFormat', () => {
  test(
    '[FORMAT-BUS-E01] a formatted tree passes',
    async () => {
      const root = fixture({ 'src/a.ts': "export const a = 'x';\n" });
      expect(await checkFormat(root)).toStrictEqual({
        name: 'format',
        status: 'pass',
        detail: 'tudo formatado',
        problems: [],
      });
    },
    PRETTIER,
  );

  test(
    '[FORMAT-BUS-E02] every unformatted file is a problem, without the summary line',
    async () => {
      const root = fixture({
        'src/a.ts': "export const a = 'x';\n",
        'src/b.ts': 'export const b = "y"\n',
        'src/c.ts': 'export  const c=1\n',
      });
      expect(await checkFormat(root)).toStrictEqual({
        name: 'format',
        status: 'fail',
        detail: '2 problema(s)',
        problems: [unformatted('src/b.ts'), unformatted('src/c.ts')],
      });
    },
    PRETTIER,
  );

  test(
    '[FORMAT-BUS-E03] a single unformatted file is a single problem',
    async () => {
      const root = fixture({ 'lib/only.ts': 'export const only = "x"\n' });
      expect((await checkFormat(root)).problems).toStrictEqual([unformatted('lib/only.ts')]);
    },
    PRETTIER,
  );

  test(
    '[FORMAT-BUS-E04] the configuration of the root is the one used',
    async () => {
      const root = fixture({ 'src/a.ts': 'export const a = "x";\n' }, '{ "singleQuote": false }\n');
      expect((await checkFormat(root)).status).toBe('pass');
    },
    PRETTIER,
  );

  test(
    '[FORMAT-BUS-E05] warnings of a run that succeeded are not problems',
    async () => {
      const root = fixture(
        { 'src/a.ts': "export const a = 'x';\n" },
        '{ "singleQuote": true, "bogus": 1 }\n',
      );
      expect(await checkFormat(root)).toStrictEqual({
        name: 'format',
        status: 'pass',
        detail: 'tudo formatado',
        problems: [],
      });
    },
    PRETTIER,
  );

  test(
    '[FORMAT-BUS-E06] a file Prettier cannot parse fails with the output of Prettier',
    async () => {
      const root = fixture({ 'src/d.ts': 'export const = ;\n' });
      expect(await checkFormat(root)).toStrictEqual({
        name: 'format',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'prettier',
            location: '.',
            message: [
              'Checking formatting...',
              'Error occurred when checking code style in the above file.',
              '[error] src/d.ts: SyntaxError: Variable declaration expected. (1:14)',
              '[error] > 1 | export const = ;',
              '[error]     |              ^',
              '[error]   2 |',
            ].join('\n'),
            hint: 'Corrija o erro do Prettier.',
          },
        ],
      });
    },
    PRETTIER,
  );
});

describe('writeFormat', () => {
  test(
    '[FORMAT-BUS-E07] formats every file with the configuration of the root',
    async () => {
      const root = fixture({
        'src/b.ts': 'export const b = "y"\n',
        'src/c.ts': 'export  const c=1\n',
      });
      expect(await writeFormat(root)).toBe(true);
      expect(readFileSync(join(root, 'src/b.ts'), 'utf8')).toBe("export const b = 'y';\n");
      expect(readFileSync(join(root, 'src/c.ts'), 'utf8')).toBe('export const c = 1;\n');
      expect((await checkFormat(root)).status).toBe('pass');
    },
    PRETTIER,
  );

  test(
    '[FORMAT-BUS-E08] reports failure when a file cannot be parsed',
    async () => {
      const root = fixture({ 'src/d.ts': 'export const = ;\n' });
      expect(await writeFormat(root)).toBe(false);
      expect(readFileSync(join(root, 'src/d.ts'), 'utf8')).toBe('export const = ;\n');
    },
    PRETTIER,
  );
});
