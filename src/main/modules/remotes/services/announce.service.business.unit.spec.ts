import { describe, expect, test } from 'vitest';
import { RecordedMock as Ipc } from '../../../shared/providers/ipc/mocks/recorded.mock';
import { AnnounceService } from './announce.service';

describe('AnnounceService', () => {
  test('[ANNOUN-BUS-U01] a new focus tells the windows to read everything again, and the machines changed', () => {
    const ipc = new Ipc();
    expect(new AnnounceService(ipc).execute('focus')).toStrictEqual({ ok: true, value: 1 });
    expect(ipc.sent).toStrictEqual([
      { channel: 'host:restored', data: {} },
      { channel: 'remotes:changed', data: {} },
    ]);
  });

  test('[ANNOUN-BUS-U02] a connection that changed only tells that the machines changed', () => {
    const ipc = new Ipc();
    expect(new AnnounceService(ipc).execute('state')).toStrictEqual({ ok: true, value: 1 });
    expect(ipc.sent).toStrictEqual([{ channel: 'remotes:changed', data: {} }]);
  });

  test('[ANNOUN-BUS-U03] windows that fail come back as the failure, at the first warning', () => {
    const ipc = new Ipc({ code: 'no-window', message: 'sem janela' });
    expect(new AnnounceService(ipc).execute('focus')).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'sem janela' },
    });
    expect(new AnnounceService(ipc).execute('state')).toStrictEqual({
      ok: false,
      error: { code: 'no-window', message: 'sem janela' },
    });
    expect(ipc.sent).toStrictEqual([]);
  });
});
