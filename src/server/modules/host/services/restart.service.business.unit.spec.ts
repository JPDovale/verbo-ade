import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { RestartService } from './restart.service';

describe('RestartService', () => {
  test('[REST0-BUS-U01] with no turn running, restarts the server', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    turns.finish('c1');
    const lifecycle = new FixedMock();
    expect(new RestartService(turns, lifecycle).execute()).toStrictEqual({
      ok: true,
      value: { restarting: true },
    });
    expect(lifecycle.restarts).toBe(1);
  });

  test('[REST0-BUS-U02] with a turn running, does not restart', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const lifecycle = new FixedMock();
    expect(new RestartService(turns, lifecycle).execute()).toStrictEqual({
      ok: true,
      value: { restarting: false },
    });
    expect(lifecycle.restarts).toBe(0);
  });

  test('[REST0-BUS-U03] with a turn waiting for the person, does not restart', () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    void turns.ask('c1', { kind: 'permission', tool: 'Bash', input: 'ls' });
    const lifecycle = new FixedMock();
    expect(turns.activity().asking).toStrictEqual(['c1']);
    expect(new RestartService(turns, lifecycle).execute()).toStrictEqual({
      ok: true,
      value: { restarting: false },
    });
    expect(lifecycle.restarts).toBe(0);
  });

  test('[REST0-BUS-U04] passes on a failure to restart', () => {
    const broken = { code: 'io', message: 'não saiu' };
    expect(
      new RestartService(
        new TurnsRepository(),
        new FixedMock(undefined, { restart: broken }),
      ).execute(),
    ).toStrictEqual({ ok: false, error: broken });
  });
});
