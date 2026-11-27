import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { readSource, type SourceFile } from '../shared/source.js';
import { environmentProblems } from './environment.js';

const ENV_FILE = 'src/main/shared/config/env.ts';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true }));
});

function sourceOf(path: string, code: string): SourceFile {
  const root = mkdtempSync(join(tmpdir(), 'verbo-environment-'));
  roots.push(root);
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), code);
  return readSource(root, path);
}

describe('environmentProblems', () => {
  test('[ENVIRO-BUS-U01] each process.env read outside the config file is reported', () => {
    const source = sourceOf(
      'src/main/x.ts',
      'const a = process.env.A;\n\nconst { B } = process.env;\n',
    );
    const hint = `Declare a variável (com schema zod) em ${ENV_FILE} e use o valor validado.`;
    expect(environmentProblems(source, ENV_FILE)).toStrictEqual([
      {
        code: 'VERBO-S010',
        location: 'src/main/x.ts:1',
        message: 'process.env lido fora da configuração.',
        hint,
      },
      {
        code: 'VERBO-S010',
        location: 'src/main/x.ts:3',
        message: 'process.env lido fora da configuração.',
        hint,
      },
    ]);
  });

  test('[ENVIRO-BUS-U02] the config file itself reads process.env freely', () => {
    const source = sourceOf(ENV_FILE, 'export const a = process.env.A;\n');
    expect(environmentProblems(source, ENV_FILE)).toStrictEqual([]);
  });

  test('[ENVIRO-BUS-U03] other members of process and computed reads are not process.env', () => {
    const source = sourceOf('src/main/x.ts', "process.argv;\nprocess['env'];\nenv.process;\n");
    expect(environmentProblems(source, ENV_FILE)).toStrictEqual([]);
  });

  test('[ENVIRO-BUS-U04] the hint names the config file it was given', () => {
    const source = sourceOf('src/x.ts', 'process.env.X;\n');
    expect(environmentProblems(source, 'src/config.ts')).toStrictEqual([
      {
        code: 'VERBO-S010',
        location: 'src/x.ts:1',
        message: 'process.env lido fora da configuração.',
        hint: 'Declare a variável (com schema zod) em src/config.ts e use o valor validado.',
      },
    ]);
  });
});
