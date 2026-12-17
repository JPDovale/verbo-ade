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

/** Todas as pastas, sem corte que importe. */
const ALL = { wanted: () => true, limit: 500 };

describe('FsAdapter (directories)', () => {
  test('[FS-BUS-U01] the personal folder is the one the assembly gave', () => {
    expect(new FsAdapter('/home/ana').personal()).toStrictEqual({ ok: true, value: '/home/ana' });
  });

  test('[FS-BUS-U02] lists the folders inside, hidden ones too, with the path of each, and leaves the files out', async () => {
    const dir = folder();
    mkdirSync(join(dir, 'loja'));
    mkdirSync(join(dir, '.cache'));
    mkdirSync(join(dir, 'Área de trabalho'));
    writeFileSync(join(dir, 'notas.txt'), 'x');
    const listed = await new FsAdapter('/home/ana').list(dir, ALL);
    expect(listed.ok && { ...listed.value, folders: sorted(listed.value.folders) }).toStrictEqual({
      path: dir,
      parent: dirname(dir),
      folders: [
        { name: '.cache', path: join(dir, '.cache') },
        { name: 'Área de trabalho', path: join(dir, 'Área de trabalho') },
        { name: 'loja', path: join(dir, 'loja') },
      ],
      truncated: false,
    });
  });

  test('[FS-BUS-U03] the path comes back absolute and normalized', async () => {
    const dir = folder();
    mkdirSync(join(dir, 'loja', 'src'), { recursive: true });
    expect(await new FsAdapter('/home/ana').list(`${dir}/loja/src/..//`, ALL)).toStrictEqual({
      ok: true,
      value: {
        path: join(dir, 'loja'),
        parent: dir,
        folders: [{ name: 'src', path: join(dir, 'loja', 'src') }],
        truncated: false,
      },
    });
  });

  test('[FS-BUS-U04] the root of the disk has no folder above', async () => {
    const listed = await new FsAdapter('/home/ana').list('/', ALL);
    expect(listed.ok && [listed.value.path, listed.value.parent]).toStrictEqual(['/', null]);
  });

  test('[FS-BUS-U05] a link to a folder counts as a folder, where the link is; a broken one and one to a file do not', async () => {
    const dir = folder();
    const elsewhere = folder();
    mkdirSync(join(elsewhere, 'projetos'));
    writeFileSync(join(elsewhere, 'arquivo.txt'), 'x');
    symlinkSync(join(elsewhere, 'projetos'), join(dir, 'projetos'));
    symlinkSync(join(elsewhere, 'arquivo.txt'), join(dir, 'arquivo'));
    symlinkSync(join(elsewhere, 'sumiu'), join(dir, 'quebrado'));
    symlinkSync(join(dir, 'laco'), join(dir, 'laco'));
    expect(await new FsAdapter('/home/ana').list(dir, ALL)).toStrictEqual({
      ok: true,
      value: {
        path: dir,
        parent: dirname(dir),
        folders: [{ name: 'projetos', path: join(dir, 'projetos') }],
        truncated: false,
      },
    });
  });

  test('[FS-BUS-U06] a folder that does not exist is not-found, and a file is not-a-folder', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'notas.txt'), 'x');
    const adapter = new FsAdapter('/home/ana');
    expect(await adapter.list(join(dir, 'sumiu'), ALL)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${join(dir, 'sumiu')} não existe.` },
    });
    expect(await adapter.list(join(dir, 'notas.txt', 'dentro'), ALL)).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${join(dir, 'notas.txt', 'dentro')} não existe.` },
    });
    expect(await adapter.list(join(dir, 'notas.txt'), ALL)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-folder', message: `${join(dir, 'notas.txt')} não é uma pasta.` },
    });
  });

  test('[FS-BUS-U07] a folder the system does not let read is io-failed, with what the system said', async () => {
    const long = join(folder(), 'a'.repeat(300));
    expect(await new FsAdapter('/home/ana').list(long, ALL)).toStrictEqual({
      ok: false,
      error: {
        code: 'io-failed',
        message: `${long}: ENAMETOOLONG: name too long, stat '${long}'`,
      },
    });
  });

  test('[FS-BUS-U08] a folder is a repository when it has a .git inside, a folder or (in a worktree) a file', async () => {
    const dir = folder();
    mkdirSync(join(dir, 'clone', '.git'), { recursive: true });
    mkdirSync(join(dir, 'worktree'));
    writeFileSync(join(dir, 'worktree', '.git'), 'gitdir: /x/.git/worktrees/w\n');
    mkdirSync(join(dir, 'solta'));
    const adapter = new FsAdapter('/home/ana');
    expect([
      await adapter.repository(join(dir, 'clone')),
      await adapter.repository(join(dir, 'worktree')),
      await adapter.repository(join(dir, 'solta')),
      await adapter.repository(join(dir, 'sumiu')),
    ]).toStrictEqual([
      { ok: true, value: true },
      { ok: true, value: true },
      { ok: true, value: false },
      { ok: true, value: false },
    ]);
  });

  test('[FS-BUS-U09] the reading stops at the limit and says the folder has more', async () => {
    const dir = folder();
    ['a', 'b', 'c', 'd', 'e'].forEach((name) => mkdirSync(join(dir, name)));
    const listed = await new FsAdapter('/home/ana').list(dir, { wanted: () => true, limit: 3 });
    expect(
      listed.ok && [
        listed.value.folders.length,
        listed.value.truncated,
        listed.value.folders.every((item) => item.path === join(dir, item.name)),
      ],
    ).toStrictEqual([3, true, true]);
  });

  test('[FS-BUS-U10] with exactly the limit of folders nothing was cut, whatever else the folder has', async () => {
    const dir = folder();
    ['a', 'b', 'c'].forEach((name) => mkdirSync(join(dir, name)));
    ['x.txt', 'y.txt', 'z.txt'].forEach((name) => writeFileSync(join(dir, name), 'x'));
    symlinkSync(join(dir, 'x.txt'), join(dir, 'atalho'));
    const listed = await new FsAdapter('/home/ana').list(dir, { wanted: () => true, limit: 3 });
    expect(listed.ok && { ...listed.value, folders: sorted(listed.value.folders) }).toStrictEqual({
      path: dir,
      parent: dirname(dir),
      folders: [
        { name: 'a', path: join(dir, 'a') },
        { name: 'b', path: join(dir, 'b') },
        { name: 'c', path: join(dir, 'c') },
      ],
      truncated: false,
    });
  });

  test('[FS-BUS-U11] only the names the selection wants count, for the list and for the limit', async () => {
    const dir = folder();
    ['.git', '.cache', '.config', 'loja', 'docs'].forEach((name) => mkdirSync(join(dir, name)));
    const visible = { wanted: (name: string) => !name.startsWith('.'), limit: 2 };
    const listed = await new FsAdapter('/home/ana').list(dir, visible);
    expect(listed.ok && { ...listed.value, folders: sorted(listed.value.folders) }).toStrictEqual({
      path: dir,
      parent: dirname(dir),
      folders: [
        { name: 'docs', path: join(dir, 'docs') },
        { name: 'loja', path: join(dir, 'loja') },
      ],
      truncated: false,
    });
  });

  test('[FS-BUS-U12] a folder with thousands of folders gives only the limit, and says it was cut', async () => {
    const dir = folder();
    Array.from({ length: 2000 }, (_, index) => mkdirSync(join(dir, `p${String(index)}`)));
    const listed = await new FsAdapter('/home/ana').list(dir, { wanted: () => true, limit: 500 });
    expect(listed.ok && [listed.value.folders.length, listed.value.truncated]).toStrictEqual([
      500,
      true,
    ]);
  });
});
