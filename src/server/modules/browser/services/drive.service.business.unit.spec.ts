import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { DriveService } from './drive.service';

const OWNER = { chat: 'loja', title: 'Conferir a loja' };

/** Um revezamento com uma interface piloto e os pedidos que foram a ela. */
function piloted(clock: FixedMock) {
  const transport = new RecordedMock();
  const relay = new RelayRepository(clock, transport);
  transport.arrive(CAPABILITIES.pilot, 'ui-1');
  const sent = () => transport.published.map((item) => item.data);
  return { relay, sent };
}

describe('DriveService', () => {
  test('[DRIVE-BUS-U01] sends the command of the chat (with an id of its own) and comes back with the reply', async () => {
    const clock = new FixedMock();
    const { relay, sent } = piloted(clock);
    const replied = new DriveService(relay, clock).execute(OWNER, 'b2', { kind: 'read' });
    expect(sent()).toStrictEqual([
      {
        pilot: 'ui-1',
        command: { id: 'loja-t1', owner: OWNER, tab: 'b2', action: { kind: 'read' } },
      },
    ]);
    relay.answer('loja-t1', { text: 'Página: Loja' });
    expect(await replied).toStrictEqual({ text: 'Página: Loja' });
    expect(clock.sleeps).toStrictEqual([90_000]);
  });

  test('[DRIVE-BUS-U02] without a tab it goes without one; waiting on the page adds the seconds asked to the time of the reply', () => {
    const clock = new FixedMock();
    const { relay, sent } = piloted(clock);
    void new DriveService(relay, clock).execute(OWNER, undefined, { kind: 'wait', seconds: 10 });
    expect(sent()).toStrictEqual([
      {
        pilot: 'ui-1',
        command: { id: 'loja-t1', owner: OWNER, action: { kind: 'wait', seconds: 10 } },
      },
    ]);
    void new DriveService(relay, clock).execute(OWNER, undefined, { kind: 'wait', text: 'Pago' });
    expect(clock.sleeps).toStrictEqual([100_000, 120_000]);
  });
});
