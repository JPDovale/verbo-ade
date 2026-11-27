import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { IgnoreRepository } from './ignore.repository';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-ignore-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const BLOCK =
  '# Verbo ADE: a saída dos comandos dos chats fica só nesta máquina\nchats/*/outputs/\n';

function gitignore(dir: string): string {
  return readFileSync(join(dir, '.gitignore'), 'utf8');
}

describe('IgnoreRepository', () => {
  test('[CHIGNR-BUS-U01] without a .gitignore it creates one that ignores the command outputs', () => {
    const dir = root();
    expect(new IgnoreRepository(new FsAdapter(dir)).ensure()).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(gitignore(dir)).toBe(BLOCK);
  });

  test('[CHIGNR-BUS-U02] keeps what the user wrote and adds the pattern after a blank line', () => {
    const dir = root();
    writeFileSync(join(dir, '.gitignore'), '.DS_Store');
    new IgnoreRepository(new FsAdapter(dir)).ensure();
    expect(gitignore(dir)).toBe(`.DS_Store\n\n${BLOCK}`);
  });

  test('[CHIGNR-BUS-U03] a .gitignore that already has the pattern is left untouched', () => {
    const dir = root();
    writeFileSync(join(dir, '.gitignore'), 'node_modules/\n  chats/*/outputs/  \n');
    const ignore = new IgnoreRepository(new FsAdapter(dir));
    expect(ignore.ensure()).toStrictEqual({ ok: true, value: false });
    expect(gitignore(dir)).toBe('node_modules/\n  chats/*/outputs/  \n');
  });

  test('[CHIGNR-BUS-U04] running twice adds the pattern once', () => {
    const dir = root();
    writeFileSync(join(dir, '.gitignore'), 'tmp/\n');
    const ignore = new IgnoreRepository(new FsAdapter(dir));
    ignore.ensure();
    expect(ignore.ensure()).toStrictEqual({ ok: true, value: false });
    expect(gitignore(dir)).toBe(`tmp/\n\n${BLOCK}`);
  });

  test('[CHIGNR-BUS-U05] a failure reading or writing the .gitignore comes back as it is', () => {
    const broken = { code: 'io-failed', message: 'sem permissão' };
    const ignore = new IgnoreRepository(
      new FaultyMock(new FsAdapter(root()), { '.gitignore': broken }),
    );
    expect(ignore.ensure()).toStrictEqual({ ok: false, error: broken });
  });
});
