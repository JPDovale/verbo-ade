import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/directories/adapters/fs.adapter';
import { BrowseService } from '../services/browse.service';
import { BrowseHandler } from './browse.handler';

const roots: string[] = [];

/** Uma pasta pessoal com um repositório, uma pasta solta e uma oculta. */
function home(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-projects-browse-handler-')));
  roots.push(dir);
  mkdirSync(join(dir, 'loja', '.git'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'antigos'), { recursive: true });
  mkdirSync(join(dir, '.ssh'));
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('BrowseHandler', () => {
  test('[BROWSE-BUS-U01] without a path, the folders of the personal folder come through the service', async () => {
    const dir = home();
    const handler = new BrowseHandler(new BrowseService(new FsAdapter(dir)));
    expect(await handler.handle({ path: null })).toStrictEqual({
      ok: true,
      value: {
        path: dir,
        parent: dirname(dir),
        folders: [
          { name: 'docs', path: join(dir, 'docs'), repository: false },
          { name: 'loja', path: join(dir, 'loja'), repository: true },
        ],
        truncated: false,
      },
    });
  });

  test('[BROWSE-BUS-U02] with a path, the folders of that folder', async () => {
    const dir = home();
    const handler = new BrowseHandler(new BrowseService(new FsAdapter(dir)));
    expect(await handler.handle({ path: join(dir, 'docs') })).toStrictEqual({
      ok: true,
      value: {
        path: join(dir, 'docs'),
        parent: dir,
        folders: [{ name: 'antigos', path: join(dir, 'docs', 'antigos'), repository: false }],
        truncated: false,
      },
    });
  });

  test('[BROWSE-BUS-U03] a folder that does not exist comes back as not-found', async () => {
    const dir = home();
    const handler = new BrowseHandler(new BrowseService(new FsAdapter(dir)));
    expect(await handler.handle({ path: join(dir, 'sumiu') })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: `${join(dir, 'sumiu')} não existe.` },
    });
  });
});
