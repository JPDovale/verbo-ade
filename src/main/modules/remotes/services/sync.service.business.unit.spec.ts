import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { SyncService } from './sync.service';

const FORJA = { id: 'forja', name: 'Forja', host: 'forja.local', user: 'ana', port: 2222 };
const PORAO = { id: 'porao', name: 'Porão', host: '10.0.0.7', user: null, port: null };

describe('SyncService', () => {
  test('[SYNC-BUS-U01] reads the list on the local server and reconciles the fleet with it', async () => {
    const fleet = new Fleet({
      replies: { 'local remotes:list': [ok({ remotes: [FORJA, PORAO] })] },
      sync: ok({ opened: ['porao'], closed: ['velha'] }),
    });
    expect(await new SyncService(fleet).execute()).toStrictEqual({
      ok: true,
      value: { opened: ['porao'], closed: ['velha'] },
    });
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'remotes:list', {}],
      ['sync', [FORJA, PORAO]],
    ]);
  });

  test('[SYNC-BUS-U02] a list that cannot be read touches no connection', async () => {
    const offline = fail({ code: 'server-offline', message: 'Fora do ar.' });
    const fleet = new Fleet({ replies: { 'local remotes:list': [offline] } });
    expect(await new SyncService(fleet).execute()).toStrictEqual({
      ok: false,
      error: { code: 'server-offline', message: 'Fora do ar.' },
    });
    expect(fleet.calls).toStrictEqual([['call', 'local', 'remotes:list', {}]]);
  });

  test('[SYNC-BUS-U05] requests made together are applied one after the other, each with the list read after the one before: the last wins', async () => {
    const fleet = new Fleet({
      replies: {
        'local remotes:list': [
          ok({ remotes: [FORJA] }),
          ok({ remotes: [FORJA, PORAO] }),
          ok({ remotes: [PORAO] }),
        ],
      },
    });
    const sync = new SyncService(fleet);
    await Promise.all([sync.execute(), sync.execute(), sync.execute()]);
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'remotes:list', {}],
      ['sync', [FORJA]],
      ['call', 'local', 'remotes:list', {}],
      ['sync', [FORJA, PORAO]],
      ['call', 'local', 'remotes:list', {}],
      ['sync', [PORAO]],
    ]);
  });

  test('[SYNC-BUS-U06] a list that fails in the middle of the line keeps the connections as they were, and the next request still runs', async () => {
    const broken = fail({ code: 'invalid-remotes', message: 'O remotes.yaml não se lê.' });
    const fleet = new Fleet({
      replies: {
        'local remotes:list': [ok({ remotes: [FORJA] }), broken, ok({ remotes: [FORJA, PORAO] })],
      },
    });
    const sync = new SyncService(fleet);
    const outcomes = await Promise.all([sync.execute(), sync.execute(), sync.execute()]);
    expect(outcomes).toStrictEqual([
      { ok: true, value: { opened: ['forja'], closed: [] } },
      { ok: false, error: { code: 'invalid-remotes', message: 'O remotes.yaml não se lê.' } },
      { ok: true, value: { opened: ['forja', 'porao'], closed: [] } },
    ]);
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'remotes:list', {}],
      ['sync', [FORJA]],
      ['call', 'local', 'remotes:list', {}],
      ['call', 'local', 'remotes:list', {}],
      ['sync', [FORJA, PORAO]],
    ]);
  });

  test('[SYNC-BUS-U03] a machine out of the schema fails the whole list: nothing is opened from it', async () => {
    const hostile = { ...FORJA, host: '-oProxyCommand=sh' };
    const fleet = new Fleet({ replies: { 'local remotes:list': [ok({ remotes: [hostile] })] } });
    expect(await new SyncService(fleet).execute()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-output',
        message: 'remotes.0.host: Use o nome, o IP ou o apelido do ssh da máquina.',
      },
    });
    expect(fleet.calls).toStrictEqual([['call', 'local', 'remotes:list', {}]]);
  });

  test('[SYNC-BUS-U04] a list from a newer server is read without the fields this code does not know', async () => {
    const newer = { remotes: [{ ...PORAO, color: 'azul' }], total: 1 };
    const fleet = new Fleet({ replies: { 'local remotes:list': [ok(newer)] } });
    expect(await new SyncService(fleet).execute()).toStrictEqual({
      ok: true,
      value: { opened: ['porao'], closed: [] },
    });
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'remotes:list', {}],
      ['sync', [PORAO]],
    ]);
  });
});
