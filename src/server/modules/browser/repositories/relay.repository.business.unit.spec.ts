import { describe, expect, test } from 'vitest';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from './relay.repository';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  action: { kind: 'read' },
};

describe('RelayRepository', () => {
  test('[RELAY-BUS-U01] the command goes by event to the newest pilot, and its answer comes back to who sent it', async () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(transport);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    transport.arrive(CAPABILITIES.pilot, 'ui-2');
    const replied = relay.expect('loja-t1');
    expect(relay.dispatch(COMMAND)).toBe(true);
    expect(transport.published).toStrictEqual([
      { name: 'browser:command', data: { pilot: 'ui-2', command: COMMAND } },
    ]);
    expect(relay.answer('loja-t1', { text: 'Página: Loja' })).toBe(true);
    expect(await replied).toStrictEqual({ text: 'Página: Loja' });
    expect(relay.answer('loja-t1', { text: 'de novo' })).toBe(false);
  });

  test('[RELAY-BUS-U02] without a pilot, the command waits in line and goes to the first one that arrives', async () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(transport);
    const replied = relay.expect('loja-t1');
    expect(relay.dispatch(COMMAND)).toBe(false);
    relay.hold(COMMAND);
    expect(transport.published).toStrictEqual([]);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    expect(transport.published).toStrictEqual([
      { name: 'browser:command', data: { pilot: 'ui-1', command: COMMAND } },
    ]);
    relay.answer('loja-t1', { text: 'feito' });
    expect(await replied).toStrictEqual({ text: 'feito' });
  });

  test('[RELAY-BUS-U07] a command held in line can be taken out once; one already sent cannot', () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(transport);
    relay.hold(COMMAND);
    expect(relay.drop('loja-t1')).toBe(true);
    expect(relay.drop('loja-t1')).toBe(false);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    expect(transport.published).toStrictEqual([]);
  });

  test('[RELAY-BUS-U06] a pilot is present while a client with the capability is connected; before any, none', () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(transport);
    expect(relay.present()).toBe(false);
    transport.arrive('events', 'ui-0');
    expect(relay.present()).toBe(false);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    expect(relay.present()).toBe(true);
  });
});
