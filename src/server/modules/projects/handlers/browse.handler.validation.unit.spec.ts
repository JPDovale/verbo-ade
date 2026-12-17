import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FixedMock } from '../../../shared/providers/directories/mocks/fixed.mock';
import { BrowseService } from '../services/browse.service';
import { BrowseHandler } from './browse.handler';

/** O handler sobre um disco de mentira, e o disco (o que foi conferido nele). */
function world() {
  const directories = new FixedMock({
    home: '/home/ana',
    listings: { '/home/ana': { path: '/home/ana', parent: '/home', folders: [] } },
  });
  return { directories, handler: new BrowseHandler(new BrowseService(directories)) };
}

describe('BrowseHandler (validation)', () => {
  test('[BROWSE-VAL-U01] refuses a path that is not absolute', async () => {
    const { handler } = world();
    expect(await dispatch(handler, { path: 'projetos/loja' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'path: Use o caminho absoluto da pasta do projeto.',
      },
    });
    expect(await dispatch(handler, { path: '~/projetos' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'path: Use o caminho absoluto da pasta do projeto.',
      },
    });
  });

  test('[BROWSE-VAL-U02] refuses a missing path (the personal folder is asked with null) and an unknown key', async () => {
    const { handler } = world();
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'path: Invalid input: expected string, received undefined',
      },
    });
    expect(await dispatch(handler, { path: null, hidden: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "hidden"' },
    });
    expect(await dispatch(handler, { path: null })).toStrictEqual({
      ok: true,
      value: { path: '/home/ana', parent: '/home', folders: [], truncated: false },
    });
  });
});
