import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from './fs.adapter';

const roots: string[] = [];

/** Uma pasta temporária vazia, pelo caminho de verdade (sem atalho no meio). */
function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-directories-')));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** As pastas de uma listagem, em ordem de nome (o disco as dá sem ordem). */
function sorted<T extends { readonly name: string }>(folders: readonly T[]): T[] {
  return folders.toSorted((a, b) => a.name.localeCompare(b.name));
}

describe('FsAdapter (directories)', () => {
  test('[FS-BUS-U01] the personal folder is the one the assembly gave', () => {
    expect(new FsAdapter('/home/ana').personal()).toStrictEqual({ ok: true, value: '/home/ana' });
  });

  test('[FS-BUS-U02] lists the folders inside, hidden ones too, with the path of each, and leaves the files out', () => {
    const dir = folder();
    mkdirSync(join(dir, 'loja'));
    mkdirSync(join(dir, '.cache'));
    mkdirSync(join(dir, 'Área de trabalho'));
    writeFileSync(join(dir, 'notas.txt'), 'x');
    const listed = new FsAdapter('/home/ana').list(dir);
    expect(listed.ok && { ...listed.value, folders: sorted(listed.value.folders) }).toStrictEqual({
      path: dir,
      parent: dirname(dir),
      folders: [
        { name: '.cache', path: join(dir, '.cache') },
        { name: 'Área de trabalho', path: join(dir, 'Área de trabalho') },
        { name: 'loja', path: join(dir, 'loja') },
      ],
    });
  });

  test('[FS-BUS-U03] the path comes back absolute and normalized', () => {
    const dir = folder();
    mkdirSync(join(dir, 'loja', 'src'), { recursive: true });
    expect(new FsAdapter('/home/ana').list(`${dir}/loja/src/..//`)).toStrictEqual({
      ok: true,
      value: {
        path: join(dir, 'loja'),
        parent: dir,
        folders: [{ name: 'src', path: join(dir, 'loja', 'src') }],
      },
    });
  });

  test('[FS-BUS-U04] the root of the disk has no folder above', () => {
    const listed = new FsAdapter('/home/ana').list('/');
    expect(listed.ok && [listed.value.path, listed.value.parent]).toStrictEqual(['/', null]);
  });

  test('[FS-BUS-U05] a link to a folder counts as a folder, where the link is; a broken one and one to a file do not', () => {
    const dir = folder();
    const elsewhere = folder();
    mkdirSync(join(elsewhere, 'projetos'));
    writeFileSync(join(elsewhere, 'arquivo.txt'), 'x');
    symlinkSync(join(elsewhere, 'projetos'), join(dir, 'projetos'));
    symlinkSync(join(elsewhere, 'arquivo.txt'), join(dir, 'arquivo'));
    symlinkSync(join(elsewhere, 'sumiu'), join(dir, 'quebrado'));
    symlinkSync(join(dir, 'laco'), join(dir, 'laco'));
    expect(new FsAdapter('/home/ana').list(dir)).toStrictEqual({
      ok: true,
      value: {
        path: dir,
        parent: dirname(dir),
        folders: [{ name: 'projetos', path: join(dir, 'projetos') }],
      },
    });
  });

  test('[FS-BUS-U06] a folder that does not exist is not-found, and a file is not-a-folder', () => {
    const dir = folder();
    writeFileSync(join(dir, 'notas.txt'), 'x');
    const adapter = new FsAdapter('/home/ana');
    expect(adapter.list(join(dir, 'sumiu'))).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${join(dir, 'sumiu')} não existe.` },
    });
    expect(adapter.list(join(dir, 'notas.txt', 'dentro'))).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${join(dir, 'notas.txt', 'dentro')} não existe.` },
    });
    expect(adapter.list(join(dir, 'notas.txt'))).toStrictEqual({
      ok: false,
      error: { code: 'not-a-folder', message: `${join(dir, 'notas.txt')} não é uma pasta.` },
    });
  });

  test('[FS-BUS-U07] a folder the system does not let read is io-failed, with what the system said', () => {
    const long = join(folder(), 'a'.repeat(300));
    expect(new FsAdapter('/home/ana').list(long)).toStrictEqual({
      ok: false,
      error: {
        code: 'io-failed',
        message: `${long}: ENAMETOOLONG: name too long, stat '${long}'`,
      },
    });
  });

  test('[FS-BUS-U08] a folder is a repository when it has a .git inside, a folder or (in a worktree) a file', () => {
    const dir = folder();
    mkdirSync(join(dir, 'clone', '.git'), { recursive: true });
    mkdirSync(join(dir, 'worktree'));
    writeFileSync(join(dir, 'worktree', '.git'), 'gitdir: /x/.git/worktrees/w\n');
    mkdirSync(join(dir, 'solta'));
    const adapter = new FsAdapter('/home/ana');
    expect([
      adapter.repository(join(dir, 'clone')),
      adapter.repository(join(dir, 'worktree')),
      adapter.repository(join(dir, 'solta')),
      adapter.repository(join(dir, 'sumiu')),
    ]).toStrictEqual([
      { ok: true, value: true },
      { ok: true, value: true },
      { ok: true, value: false },
      { ok: true, value: false },
    ]);
  });
});
