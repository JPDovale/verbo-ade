import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/lifecycle/mocks/fixed.mock';
import { TurnsRepository } from '../../chats/repositories/turns.repository';
import { RestartService } from '../services/restart.service';
import { RestartHandler } from './restart.handler';

describe('RestartHandler', () => {
  test('[RESTAR-BUS-U01] restarts the server through the service when it is idle', async () => {
    const lifecycle = new FixedMock();
    expect(
      await new RestartHandler(new RestartService(new TurnsRepository(), lifecycle)).handle({}),
    ).toStrictEqual({ ok: true, value: { restarting: true } });
    expect(lifecycle.restarts).toBe(1);
  });

  test('[RESTAR-BUS-U02] does not restart with a turn running', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const lifecycle = new FixedMock();
    expect(await new RestartHandler(new RestartService(turns, lifecycle)).handle({})).toStrictEqual(
      { ok: true, value: { restarting: false } },
    );
    expect(lifecycle.restarts).toBe(0);
  });
});
