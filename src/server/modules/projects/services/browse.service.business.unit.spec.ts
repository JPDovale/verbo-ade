import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/directories/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/directories/mocks/fixed.mock';
import { BrowseService } from './browse.service';

const roots: string[] = [];

function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-projects-browse-')));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta de mentira dentro de `/srv`, pelo nome. */
function inside(name: string) {
  return { name, path: `/srv/${name}` };
}

/** Um número com três dígitos (`007`), para os nomes saírem em ordem. */
function padded(index: number): string {
  return String(index).padStart(3, '0');
}

describe('BrowseService', () => {
  test('[BROW0-BUS-U01] only the folders, without the hidden ones, in alphabetical order, each saying if it is a repository', async () => {
    const dir = folder();
    mkdirSync(join(dir, 'zebra', '.git'), { recursive: true });
    mkdirSync(join(dir, 'Loja'));
    mkdirSync(join(dir, 'api'));
    writeFileSync(join(dir, 'api', '.git'), 'gitdir: /x\n');
    mkdirSync(join(dir, '.config'));
    writeFileSync(join(dir, 'notas.txt'), 'x');
    expect(await new BrowseService(new FsAdapter('/home/ana')).execute(dir)).toStrictEqual({
      ok: true,
      value: {
        path: dir,
        parent: dirname(dir),
        folders: [
          { name: 'api', path: join(dir, 'api'), repository: true },
          { name: 'Loja', path: join(dir, 'Loja'), repository: false },
          { name: 'zebra', path: join(dir, 'zebra'), repository: true },
        ],
        truncated: false,
      },
    });
  });

  test('[BROW0-BUS-U02] without a path, the personal folder of the user of the server', async () => {
    const home = folder();
    mkdirSync(join(home, 'projetos'));
    expect(await new BrowseService(new FsAdapter(home)).execute(null)).toStrictEqual({
      ok: true,
      value: {
        path: home,
        parent: dirname(home),
        folders: [{ name: 'projetos', path: join(home, 'projetos'), repository: false }],
        truncated: false,
      },
    });
  });

  test('[BROW0-BUS-U03] the path that comes back is the normalized one, and the root has no parent', async () => {
    const directories = new FixedMock({
      home: '/home/ana',
      listings: { '/srv/../': { path: '/', parent: null, folders: [] } },
    });
    expect(await new BrowseService(directories).execute('/srv/../')).toStrictEqual({
      ok: true,
      value: { path: '/', parent: null, folders: [], truncated: false },
    });
  });

  test('[BROW0-BUS-U04] the reading stops at 500 folders: the ones the disk gave first, in alphabetical order, and only those are checked', async () => {
    const names = Array.from({ length: 502 }, (_, index) => `p${padded(501 - index)}`);
    const directories = new FixedMock({
      home: '/home/ana',
      listings: {
        '/srv': { path: '/srv', parent: '/', folders: ['.oculta', ...names].map(inside) },
      },
      repositories: ['/srv/p500', '/srv/p501', '/srv/p001'],
    });
    const browsed = await new BrowseService(directories).execute('/srv');
    expect(
      browsed.ok && [
        browsed.value.folders.length,
        browsed.value.folders[0],
        browsed.value.folders[499],
        browsed.value.truncated,
      ],
    ).toStrictEqual([
      500,
      { name: 'p002', path: '/srv/p002', repository: false },
      { name: 'p501', path: '/srv/p501', repository: true },
      true,
    ]);
    expect([
      directories.checked.length,
      directories.checked[0],
      directories.checked[499],
    ]).toStrictEqual([500, '/srv/p002', '/srv/p501']);
  });

  test('[BROW0-BUS-U05] a folder that does not exist, or that is a file, comes back as the error of the disk', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'notas.txt'), 'x');
    const service = new BrowseService(new FsAdapter('/home/ana'));
    expect(await service.execute(join(dir, 'sumiu'))).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${join(dir, 'sumiu')} não existe.` },
    });
    expect(await service.execute(join(dir, 'notas.txt'))).toStrictEqual({
      ok: false,
      error: { code: 'not-a-folder', message: `${join(dir, 'notas.txt')} não é uma pasta.` },
    });
  });

  test('[BROW0-BUS-U06] without the personal folder, the error comes back', async () => {
    const failure = { code: 'io-failed', message: 'sem pasta pessoal' };
    const directories = new FixedMock({ home: '/home/ana', listings: {}, failure });
    expect(await new BrowseService(directories).execute(null)).toStrictEqual({
      ok: false,
      error: failure,
    });
  });

  test('[BROW0-BUS-U07] a folder that cannot be checked is listed, not given as a repository', async () => {
    const directories = new FixedMock({
      home: '/home/ana',
      listings: { '/srv': { path: '/srv', parent: '/', folders: [inside('loja')] } },
      repositories: ['/srv/loja'],
      failure: { code: 'io-failed', message: 'sem permissão' },
    });
    expect(await new BrowseService(directories).execute('/srv')).toStrictEqual({
      ok: true,
      value: {
        path: '/srv',
        parent: '/',
        folders: [{ name: 'loja', path: '/srv/loja', repository: false }],
        truncated: false,
      },
    });
  });

  test('[BROW0-BUS-U08] with exactly 500 folders nothing was cut, and the hidden ones do not count', async () => {
    const names = Array.from({ length: 500 }, (_, index) => `p${padded(index)}`);
    const directories = new FixedMock({
      home: '/home/ana',
      listings: {
        '/srv': {
          path: '/srv',
          parent: '/',
          folders: ['.git', '.cache', ...names, '.config'].map(inside),
        },
      },
    });
    const browsed = await new BrowseService(directories).execute('/srv');
    expect(
      browsed.ok && [
        browsed.value.folders.length,
        browsed.value.folders[0],
        browsed.value.folders[499],
        browsed.value.truncated,
      ],
    ).toStrictEqual([
      500,
      { name: 'p000', path: '/srv/p000', repository: false },
      { name: 'p499', path: '/srv/p499', repository: false },
      false,
    ]);
  });

  test('[BROW0-BUS-U09] a real folder with more than 500 folders comes cut, sorted and saying so', async () => {
    const dir = folder();
    Array.from({ length: 520 }, (_, index) => mkdirSync(join(dir, `p${padded(index)}`)));
    const browsed = await new BrowseService(new FsAdapter('/home/ana')).execute(dir);
    expect(
      browsed.ok && [
        browsed.value.folders.length,
        browsed.value.truncated,
        browsed.value.folders.map((item) => item.name).join() ===
          browsed.value.folders
            .map((item) => item.name)
            .toSorted((a, b) => a.localeCompare(b))
            .join(),
      ],
    ).toStrictEqual([500, true, true]);
  });
});
