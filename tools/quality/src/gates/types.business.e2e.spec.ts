import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { checkTypes } from './types.js';

const TSC = 120_000;
const HINT = 'Corrija o tipo (sem cast, sem @ts-…).';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

const OPTIONS = {
  strict: true,
  types: [],
  target: 'ES2022',
  module: 'ESNext',
  moduleResolution: 'Bundler',
  skipLibCheck: true,
};

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Os quatro projetos do gate (main, renderer, a ferramenta e as specs dela), sem `noEmit` nos configs. */
function fixture(files: Readonly<Record<string, string>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'verbo-types-'));
  roots.push(root);
  const all: Record<string, string> = {
    'tsconfig.node.json': json({ compilerOptions: OPTIONS, include: ['src/main/**/*'] }),
    'tsconfig.web.json': json({ compilerOptions: OPTIONS, include: ['src/renderer/**/*'] }),
    'tools/quality/tsconfig.json': json({
      compilerOptions: { ...OPTIONS, composite: true, rootDir: 'src', outDir: 'dist' },
      include: ['src'],
      exclude: ['src/**/*.spec.ts'],
    }),
    'tools/quality/tsconfig.spec.json': json({
      extends: './tsconfig.json',
      compilerOptions: { composite: false, declaration: false },
      include: ['src'],
      exclude: [],
    }),
    'src/main/a.ts': 'export const a: number = 1;\n',
    'src/renderer/b.ts': 'export const b: number = 1;\n',
    'tools/quality/src/c.ts': 'export const c: number = 1;\n',
    'tools/quality/src/c.spec.ts': "import { c } from './c.js';\nexport const d: number = c;\n",
    ...files,
  };
  Object.entries(all).forEach(([path, content]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  });
  return root;
}

function typeError(location: string, message: string) {
  return { code: 'TS2322', location, message, hint: HINT };
}

describe('checkTypes', () => {
  test(
    '[TYPES-BUS-E01] correct code passes; only the tool is built, the other projects emit nothing',
    async () => {
      const root = fixture();
      expect(await checkTypes(root)).toStrictEqual({
        name: 'types',
        status: 'pass',
        detail: 'sem erros de tipo',
        problems: [],
      });
      expect(readdirSync(join(root, 'src/main'))).toStrictEqual(['a.ts']);
      expect(readdirSync(join(root, 'src/renderer'))).toStrictEqual(['b.ts']);
      expect(readdirSync(join(root, 'tools/quality/dist')).toSorted()).toStrictEqual([
        'c.d.ts',
        'c.js',
      ]);
    },
    TSC,
  );

  test(
    '[TYPES-BUS-E02] every type error of every project is a problem with its code, file and line',
    async () => {
      const root = fixture({
        'src/main/a.ts': `${'\n'.repeat(10)}export const a: number = 'x';\n`,
        'src/renderer/b.ts': "export const b: number = 'y';\n",
        'tools/quality/src/c.ts': 'export const c: number = 1;\nexport const e: string = 2;\n',
        'tools/quality/src/c.spec.ts':
          "import { c } from './c.js';\n\n\nexport const d: string = c;\n",
      });
      expect(await checkTypes(root)).toStrictEqual({
        name: 'types',
        status: 'fail',
        detail: '5 problema(s)',
        problems: [
          typeError('src/main/a.ts:11', "Type 'string' is not assignable to type 'number'."),
          typeError('src/renderer/b.ts:1', "Type 'string' is not assignable to type 'number'."),
          typeError(
            'tools/quality/src/c.ts:2',
            "Type 'number' is not assignable to type 'string'.",
          ),
          typeError(
            'tools/quality/src/c.spec.ts:4',
            "Type 'number' is not assignable to type 'string'.",
          ),
          typeError(
            'tools/quality/src/c.ts:2',
            "Type 'number' is not assignable to type 'string'.",
          ),
        ],
      });
    },
    TSC,
  );

  test(
    '[TYPES-BUS-E03] the specs of the tool are checked by their own project',
    async () => {
      const root = fixture({
        'tools/quality/src/c.spec.ts': "import { c } from './c.js';\nexport const d: string = c;\n",
      });
      expect((await checkTypes(root)).problems).toStrictEqual([
        typeError(
          'tools/quality/src/c.spec.ts:2',
          "Type 'number' is not assignable to type 'string'.",
        ),
      ]);
    },
    TSC,
  );

  test(
    '[TYPES-BUS-E04] a project that fails without diagnostics is a problem with the command and the output',
    async () => {
      const root = fixture();
      rmSync(join(root, 'tsconfig.web.json'));
      expect(await checkTypes(root)).toStrictEqual({
        name: 'types',
        status: 'fail',
        detail: '1 problema(s)',
        problems: [
          {
            code: 'tsc',
            location:
              '--noEmit -p tsconfig.web.json --incremental --tsBuildInfoFile .quality/cache/web.tsbuildinfo',
            message: `error TS5058: The specified path does not exist: '${join(root, 'tsconfig.web.json')}'.`,
            hint: 'Corrija o erro do TypeScript.',
          },
        ],
      });
    },
    TSC,
  );
});
