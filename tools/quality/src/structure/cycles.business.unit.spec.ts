import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { cycleProblems } from './cycles.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

/** Escreve os arquivos (na ordem dada) e devolve as fontes lidas e o conjunto de caminhos. */
function projectOf(files: Readonly<Record<string, string>>) {
  const root = mkdtempSync(join(tmpdir(), 'imago-cycles-'));
  roots.push(root);
  const entries = Object.entries(files);
  entries.forEach(([path, code]) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), code);
  });
  const sources = new Map<string, SourceFile>(
    entries.map(([path]) => [path, readSource(root, path)]),
  );
  return { sources, files: new Set(entries.map(([path]) => path)) };
}

function fileCycle(path: readonly string[]) {
  return {
    code: 'IMAGO-S012',
    location: path[0],
    message: `Ciclo de imports: ${path.join(' → ')}.`,
    hint: 'Quebre o ciclo: o que os dois usam desce para um arquivo que nenhum deles importa de volta.',
  };
}

function folderCycle(path: readonly string[]) {
  return {
    code: 'IMAGO-S012',
    location: path[0],
    message: `Ciclo entre pastas: ${path.join(' → ')}.`,
    hint: 'Uma pasta depende da outra, nunca as duas uma da outra: mova o que é comum para uma pasta abaixo das duas.',
  };
}

describe('cycleProblems', () => {
  test('[CYCLES-BUS-U01] imports that only go one way have no cycle', () => {
    const { sources, files } = projectOf({
      'src/a/x.ts': "import { y } from './y.js';\nimport { z } from '../b/z';\n",
      'src/a/y.ts': "import { z } from '../b/z';\nexport const y = 1;\n",
      'src/b/z.ts': 'export const z = 1;\n',
    });
    expect(cycleProblems(sources, files)).toStrictEqual([]);
  });

  test('[CYCLES-BUS-U02] two files of a folder importing each other form a file cycle', () => {
    const { sources, files } = projectOf({
      'src/a/y.ts': "import { x } from './x';\nexport const y = 1;\n",
      'src/a/x.ts': "import { y } from './y';\nexport const x = 1;\n",
    });
    expect(cycleProblems(sources, files)).toStrictEqual([
      fileCycle(['src/a/x.ts', 'src/a/y.ts', 'src/a/x.ts']),
    ]);
  });

  test('[CYCLES-BUS-U03] a file importing itself is not a cycle', () => {
    const { sources, files } = projectOf({
      'src/a/x.ts': "import { x as again } from './x';\nexport const x = 1;\n",
    });
    expect(cycleProblems(sources, files)).toStrictEqual([]);
  });

  test('[CYCLES-BUS-U04] the cycle starts at the file it returns to, without the path into it', () => {
    const { sources, files } = projectOf({
      'src/a/a.ts': "import './p';\nimport './q';\n",
      'src/a/p.ts': "import './q';\n",
      'src/a/q.ts': "import './leaf';\nimport './r';\n",
      'src/a/r.ts': "import './q';\n",
      'src/a/leaf.ts': 'export const leaf = 1;\n',
    });
    expect(cycleProblems(sources, files)).toStrictEqual([
      fileCycle(['src/a/q.ts', 'src/a/r.ts', 'src/a/q.ts']),
    ]);
  });

  test('[CYCLES-BUS-U05] a file reached twice without going back is not a cycle', () => {
    const { sources, files } = projectOf({
      'src/a/a.ts': "import './b';\nimport './c';\n",
      'src/a/b.ts': "import './d';\n",
      'src/a/c.ts': "import './d';\n",
      'src/a/d.ts': 'export const d = 1;\n',
    });
    expect(cycleProblems(sources, files)).toStrictEqual([]);
  });

  test('[CYCLES-BUS-U06] two folders depending on each other form a folder cycle', () => {
    const { sources, files } = projectOf({
      'src/a/x.ts': "import { y } from '../b/y';\n",
      'src/a/w.ts': 'export const w = 1;\n',
      'src/b/z.ts': "import { w } from '../a/w';\n",
      'src/b/y.ts': 'export const y = 1;\n',
    });
    expect(cycleProblems(sources, files)).toStrictEqual([folderCycle(['src/a', 'src/b', 'src/a'])]);
  });

  test('[CYCLES-BUS-U07] a cycle across folders is reported as a file cycle and a folder cycle', () => {
    const { sources, files } = projectOf({
      'src/b/y.ts': "import { x } from '../a/x';\n",
      'src/a/x.ts': "import { y } from '../b/y';\n",
    });
    expect(cycleProblems(sources, files)).toStrictEqual([
      fileCycle(['src/a/x.ts', 'src/b/y.ts', 'src/a/x.ts']),
      folderCycle(['src/a', 'src/b', 'src/a']),
    ]);
  });

  test('[CYCLES-BUS-U08] folder cycles come out in the order of the folder names', () => {
    const { sources, files } = projectOf({
      'src/a/x.ts': "import '../c/q';\nimport '../b/p';\n",
      'src/a/w.ts': 'export const w = 1;\n',
      'src/b/p.ts': 'export const p = 1;\n',
      'src/b/p2.ts': "import '../a/w';\n",
      'src/c/q.ts': 'export const q = 1;\n',
      'src/c/q2.ts': "import '../a/w';\n",
    });
    expect(cycleProblems(sources, files)).toStrictEqual([
      folderCycle(['src/a', 'src/b', 'src/a']),
      folderCycle(['src/a', 'src/c', 'src/a']),
    ]);
  });

  test('[CYCLES-BUS-U09] packages and imports of missing files are not edges', () => {
    const { sources, files } = projectOf({
      'src/a/x.ts': "import 'zod';\nimport './missing';\nimport '../b/y';\n",
      'src/b/y.ts': "import '../a/gone';\n",
    });
    expect(cycleProblems(sources, files)).toStrictEqual([]);
  });

  test('[CYCLES-BUS-U10] only the sources given are followed', () => {
    const { sources } = projectOf({
      'src/a/x.ts': "import './y';\n",
      'src/a/y.ts': "import './x';\n",
    });
    expect(cycleProblems(sources, new Set(['src/a/x.ts']))).toStrictEqual([]);
  });

  test('[CYCLES-BUS-U11] a known file without a source is a dead end', () => {
    const { sources } = projectOf({ 'src/a/x.ts': "import './y';\n" });
    expect(cycleProblems(sources, new Set(['src/a/x.ts', 'src/a/y.ts']))).toStrictEqual([]);
  });

  test('[CYCLES-BUS-U12] unresolved imports do not create folders, not even the root one', () => {
    const { sources, files } = projectOf({
      'x.ts': "import './a/y';\n",
      'a/y.ts': "import 'zod';\nimport { y } from './y';\nexport const y = 1;\n",
    });
    expect(cycleProblems(sources, files)).toStrictEqual([]);
  });
});
