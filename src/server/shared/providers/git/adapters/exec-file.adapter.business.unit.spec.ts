import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ExecFileAdapter } from './exec-file.adapter';

const roots: string[] = [];

function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-git-')));
  roots.push(dir);
  return dir;
}

/** Um repositório novo, com o `user.name` dado. */
function repository(name: string): string {
  const dir = folder();
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'config', 'user.name', name]);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('ExecFileAdapter', () => {
  test('[GITEFA-BUS-U01] the root of a repository is its top folder, even from a subfolder', () => {
    const dir = repository('Ana');
    mkdirSync(join(dir, 'src', 'app'), { recursive: true });
    expect(new ExecFileAdapter().root(join(dir, 'src', 'app'))).toStrictEqual({
      ok: true,
      value: dir,
    });
  });

  test('[GITEFA-BUS-U02] a folder outside any repository is refused', () => {
    const dir = folder();
    expect(new ExecFileAdapter().root(dir)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${dir} não está num repositório git.` },
    });
  });

  test('[GITEFA-BUS-U03] the author is the user.name of the repository', () => {
    expect(new ExecFileAdapter().author(repository('Ana Souza'))).toStrictEqual({
      ok: true,
      value: 'Ana Souza',
    });
  });

  test('[GITEFA-BUS-U04] an empty user.name means no author', () => {
    expect(new ExecFileAdapter().author(repository(''))).toStrictEqual({ ok: true, value: null });
  });
});
