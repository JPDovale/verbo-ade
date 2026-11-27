import { describe, expect, test } from 'vitest';
import { windowContract } from '../../../../shared/contracts/window.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { FolderService } from '../services/folder.service';
import { FolderHandler } from './folder.handler';

function handler(folder: string | null): FolderHandler {
  return new FolderHandler(new FolderService(new RecordedMock(false, true, folder)));
}

describe('FolderHandler (contract)', () => {
  test('[WNFLDH-CTR-U01] serves the folder operation of the window contract', () => {
    expect(handler(null).contract).toBe(windowContract.folder);
  });

  test('[WNFLDH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(handler('/home/ana'), { title: 'Abrir' })).toStrictEqual({
      ok: true,
      value: { path: '/home/ana' },
    });
  });
});
