import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { shellProblems } from './shells.js';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(path: string, code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-shells-'));
  roots.push(root);
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), code);
  return readSource(root, path);
}

const HINT =
  'Nada de script gerado nem de shell escolhido no código: o comando passa pelo provider de processos (que roda o programa com os argumentos), e o shell de um terminal vem da montagem.';

const FILE = 'src/server/modules/agents/services/evals.service.ts';

describe('shellProblems', () => {
  test('[SHELLS-BUS-U01] choosing a shell or writing a script with a shebang is reported at its line', () => {
    const source = sourceOf(
      FILE,
      [
        "const a = run('sh', ['-c', line]);",
        'const b = `#!/bin/sh\\nexec docker "$@"`;',
        "const c = env.COMSPEC ?? 'powershell.exe';",
        "const d = first.startsWith('#!');",
        "const e = 'shell';",
        '',
      ].join('\n'),
    );
    expect(shellProblems(source)).toStrictEqual([
      {
        code: 'VERBO-S023',
        location: `${FILE}:1`,
        message: 'O código usa o shell sh.',
        hint: HINT,
      },
      {
        code: 'VERBO-S023',
        location: `${FILE}:2`,
        message: 'O código usa um script com shebang.',
        hint: HINT,
      },
      {
        code: 'VERBO-S023',
        location: `${FILE}:3`,
        message: 'O código usa o shell powershell.exe.',
        hint: HINT,
      },
      {
        code: 'VERBO-S023',
        location: `${FILE}:4`,
        message: 'O código usa um script com shebang.',
        hint: HINT,
      },
    ]);
  });

  test('[SHELLS-BUS-U02] a program run by name with its arguments is fine', () => {
    const source = sourceOf(FILE, "const a = run('git', ['status', '--short']);\n");
    expect(shellProblems(source)).toStrictEqual([]);
  });
});
