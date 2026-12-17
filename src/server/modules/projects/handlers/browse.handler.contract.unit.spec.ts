import { describe, expect, test } from 'vitest';
import { projectsContract } from '../../../../shared/contracts/projects.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/directories/mocks/fixed.mock';
import { BrowseService } from '../services/browse.service';
import { BrowseHandler } from './browse.handler';

/** O handler sobre um disco de mentira: `/srv` com um repositório e uma pasta solta. */
function handlerOf(): BrowseHandler {
  const directories = new FixedMock({
    home: '/home/ana',
    listings: {
      '/srv': {
        path: '/srv',
        parent: '/',
        folders: [
          { name: 'loja', path: '/srv/loja' },
          { name: 'backup', path: '/srv/backup' },
        ],
      },
    },
    repositories: ['/srv/loja'],
  });
  return new BrowseHandler(new BrowseService(directories));
}

describe('BrowseHandler (contract)', () => {
  test('[BROWSE-CTR-U01] serves the browse operation of the projects contract', () => {
    expect(handlerOf().contract).toBe(projectsContract.browse);
  });

  test('[BROWSE-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handlerOf(), { path: '/srv' })).toStrictEqual({
      ok: true,
      value: {
        path: '/srv',
        parent: '/',
        folders: [
          { name: 'backup', path: '/srv/backup', repository: false },
          { name: 'loja', path: '/srv/loja', repository: true },
        ],
        truncated: false,
      },
    });
  });

  test('[BROWSE-CTR-U03] a folder that does not exist comes back through the transport as not-found', async () => {
    expect(await dispatch(handlerOf(), { path: '/sumiu' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: '/sumiu não existe.' },
    });
  });

  test('[BROWSE-CTR-U04] a folder cut at the limit comes back through the transport saying so', async () => {
    const folders = Array.from({ length: 501 }, (_, index) => ({
      name: `p${String(index).padStart(3, '0')}`,
      path: `/srv/p${String(index).padStart(3, '0')}`,
    }));
    const directories = new FixedMock({
      home: '/home/ana',
      listings: { '/srv': { path: '/srv', parent: '/', folders } },
    });
    expect(
      await dispatch(new BrowseHandler(new BrowseService(directories)), { path: '/srv' }),
    ).toStrictEqual({
      ok: true,
      value: {
        path: '/srv',
        parent: '/',
        folders: folders.slice(0, 500).map((folder) => ({ ...folder, repository: false })),
        truncated: true,
      },
    });
  });
});
