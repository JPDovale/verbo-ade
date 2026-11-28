import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { DriveService } from './drive.service';

const OWNER = { chat: 'loja', title: 'Conferir a loja' };

describe('DriveService', () => {
  test('[DRIVE-BUS-U01] sends the command of the chat (with an id of its own) and comes back with the reply', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const waiting = relay.next('ui-1', 25_000);
    const replied = new DriveService(relay, clock).execute(OWNER, 'b2', { kind: 'read' });
    expect(await waiting).toStrictEqual({
      id: 'loja-t1',
      owner: OWNER,
      tab: 'b2',
      action: { kind: 'read' },
    });
    relay.answer('loja-t1', { text: 'Página: Loja' });
    expect(await replied).toStrictEqual({ text: 'Página: Loja' });
    expect(clock.sleeps).toStrictEqual([25_000, 90_000]);
  });

  test('[DRIVE-BUS-U02] without a tab it goes without one; waiting on the page adds the seconds asked to the time of the reply', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const waiting = relay.next('ui-1', 25_000);
    void new DriveService(relay, clock).execute(OWNER, undefined, { kind: 'wait', seconds: 10 });
    expect(await waiting).toStrictEqual({
      id: 'loja-t1',
      owner: OWNER,
      action: { kind: 'wait', seconds: 10 },
    });
    void new DriveService(relay, clock).execute(OWNER, undefined, { kind: 'wait', text: 'Pago' });
    expect(clock.sleeps).toStrictEqual([25_000, 100_000, 5000, 120_000]);
  });
});
