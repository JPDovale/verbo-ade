import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { FolderService } from '../services/folder.service';
import { FolderHandler } from './folder.handler';

function setup() {
  const window = new RecordedMock(false, true, '/home/ana');
  return { window, handler: new FolderHandler(new FolderService(window)) };
}

describe('FolderHandler (validation)', () => {
  test('[WNFLDH-VAL-U01] refuses an input without the title, and opens no dialog', async () => {
    const { window, handler } = setup();
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'title: Invalid input: expected string, received undefined',
      },
    });
    expect(window.calls).toStrictEqual([]);
  });
});
