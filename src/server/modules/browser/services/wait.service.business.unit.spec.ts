import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { WaitService } from './wait.service';

describe('WaitService', () => {
  test('[WAIT1-BUS-U01] the interface waits up to 25 seconds for a command, and gets the one sent', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const waiting = new WaitService(relay).execute('ui-1');
    const command = {
      id: 'loja-t1',
      owner: { chat: 'loja', title: '' },
      action: { kind: 'screenshot' as const },
    };
    void relay.send(command, { grace: 1, reply: 1 });
    expect(await waiting).toStrictEqual({ ok: true, value: command });
    expect(clock.sleeps[0]).toBe(25_000);
  });

  test('[WAIT1-BUS-U02] with no command in the time, null', async () => {
    const clock = new FixedMock();
    const waiting = new WaitService(new RelayRepository(clock)).execute('ui-1');
    await clock.elapse();
    expect(await waiting).toStrictEqual({ ok: true, value: null });
  });
});
