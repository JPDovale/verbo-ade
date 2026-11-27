import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { FolderService } from '../services/folder.service';
import { FolderHandler } from './folder.handler';

describe('FolderHandler', () => {
  test('[WNFLDH-BUS-U01] answers the folder chosen in the dialog, or null when canceled', async () => {
    const chosen = new FolderHandler(new FolderService(new RecordedMock(false, true, '/home/ana')));
    const canceled = new FolderHandler(new FolderService(new RecordedMock()));
    expect(await chosen.handle({ title: 'Abrir projeto' })).toStrictEqual({
      ok: true,
      value: { path: '/home/ana' },
    });
    expect(await canceled.handle({ title: 'Abrir projeto' })).toStrictEqual({
      ok: true,
      value: { path: null },
    });
  });

  test('[WNFLDH-BUS-U02] without a window the error comes back as it is', async () => {
    const handler = new FolderHandler(new FolderService(new RecordedMock(false, false)));
    expect(await handler.handle({ title: 'Abrir' })).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });
});
