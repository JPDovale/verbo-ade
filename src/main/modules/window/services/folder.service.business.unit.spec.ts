import { describe, expect, test } from 'vitest';
import { RecordedMock } from '../../../shared/providers/window/mocks/recorded.mock';
import { FolderService } from './folder.service';

describe('FolderService', () => {
  test('[WNFLDS-BUS-U01] opens the folder dialog with the title and answers the chosen folder', async () => {
    const window = new RecordedMock(false, true, '/home/ana/loja');
    expect(await new FolderService(window).execute('Abrir projeto')).toStrictEqual({
      ok: true,
      value: '/home/ana/loja',
    });
    expect(window.calls).toStrictEqual(['folder:Abrir projeto']);
  });

  test('[WNFLDS-BUS-U02] a canceled dialog answers null, and without a window it fails', async () => {
    expect(await new FolderService(new RecordedMock()).execute('Abrir')).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(await new FolderService(new RecordedMock(false, false)).execute('Abrir')).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'Não há janela aberta.' },
    });
  });
});
