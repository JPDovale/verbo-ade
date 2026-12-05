import { describe, expect, test } from 'vitest';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from './relay.repository';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  action: { kind: 'read' },
};
const LIMITS = { grace: 5000, reply: 90_000 };

describe('RelayRepository', () => {
  test('[RELAY-BUS-U01] the command goes by event to the newest pilot, and its answer comes back to who sent it', async () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(new FixedMock(), transport);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    transport.arrive(CAPABILITIES.pilot, 'ui-2');
    const replied = relay.send(COMMAND, LIMITS);
    expect(transport.published).toStrictEqual([
      { name: 'browser:command', data: { pilot: 'ui-2', command: COMMAND } },
    ]);
    expect(relay.answer('loja-t1', { text: 'Página: Loja' })).toBe(true);
    expect(await replied).toStrictEqual({ text: 'Página: Loja' });
    expect(relay.answer('loja-t1', { text: 'de novo' })).toBe(false);
  });

  test('[RELAY-BUS-U02] without a pilot, the command waits in line and goes to the first one that arrives', async () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(new FixedMock(), transport);
    const replied = relay.send(COMMAND, LIMITS);
    expect(transport.published).toStrictEqual([]);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    expect(transport.published).toStrictEqual([
      { name: 'browser:command', data: { pilot: 'ui-1', command: COMMAND } },
    ]);
    relay.answer('loja-t1', { text: 'feito' });
    expect(await replied).toStrictEqual({ text: 'feito' });
  });

  test('[RELAY-BUS-U03] with no pilot in the grace time, the reply says the window must be opened', async () => {
    const clock = new FixedMock();
    const transport = new RecordedMock();
    const relay = new RelayRepository(clock, transport);
    const replied = relay.send(COMMAND, LIMITS);
    expect(clock.sleeps).toStrictEqual([5000, 90_000]);
    await clock.elapse();
    expect(await replied).toStrictEqual({
      text: 'Nenhuma janela do Verbo ADE ligada a este servidor está aberta: o navegador embutido mora na interface. Peça à pessoa para abrir o app e tente de novo.',
    });
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    expect(transport.published).toStrictEqual([]);
  });

  test('[RELAY-BUS-U04] a command sent and never answered comes back as silence when the time runs out', async () => {
    const clock = new FixedMock();
    const transport = new RecordedMock();
    const relay = new RelayRepository(clock, transport);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    const replied = relay.send(COMMAND, LIMITS);
    await clock.elapse();
    expect(await replied).toStrictEqual({
      text: 'O navegador não respondeu a tempo (a interface pode ter fechado ou perdido a conexão). Tente de novo.',
    });
  });

  test('[RELAY-BUS-U06] a pilot is present while a client with the capability is connected; before any, none', () => {
    const transport = new RecordedMock();
    const relay = new RelayRepository(new FixedMock(), transport);
    expect(relay.present()).toBe(false);
    transport.arrive('events', 'ui-0');
    expect(relay.present()).toBe(false);
    transport.arrive(CAPABILITIES.pilot, 'ui-1');
    expect(relay.present()).toBe(true);
  });
});
