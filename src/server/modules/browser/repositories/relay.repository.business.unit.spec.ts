import { describe, expect, test } from 'vitest';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RelayRepository } from './relay.repository';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  action: { kind: 'read' },
};
const LIMITS = { grace: 5000, reply: 90_000 };

describe('RelayRepository', () => {
  test('[RELAY-BUS-U01] the command goes to the interface waiting, and its answer comes back to who sent it', async () => {
    const relay = new RelayRepository(new FixedMock());
    const waiting = relay.next('ui-1', 25_000);
    const replied = relay.send(COMMAND, LIMITS);
    expect(await waiting).toStrictEqual(COMMAND);
    expect(relay.answer('loja-t1', { text: 'Página: Loja' })).toBe(true);
    expect(await replied).toStrictEqual({ text: 'Página: Loja' });
    expect(relay.answer('loja-t1', { text: 'de novo' })).toBe(false);
  });

  test('[RELAY-BUS-U02] without an interface waiting, the command waits in line for the next one to ask', async () => {
    const relay = new RelayRepository(new FixedMock());
    const replied = relay.send(COMMAND, LIMITS);
    expect(await relay.next('ui-1', 25_000)).toStrictEqual(COMMAND);
    relay.answer('loja-t1', { text: 'feito' });
    expect(await replied).toStrictEqual({ text: 'feito' });
  });

  test('[RELAY-BUS-U03] with no interface in the grace time, the reply says the window must be opened', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const replied = relay.send(COMMAND, LIMITS);
    expect(clock.sleeps).toStrictEqual([5000, 90_000]);
    await clock.elapse();
    expect(await replied).toStrictEqual({
      text: 'Nenhuma janela do Verbo ADE ligada a este servidor está aberta: o navegador embutido mora na interface. Peça à pessoa para abrir o app e tente de novo.',
    });
    expect(await Promise.race([relay.next('ui-1', 1), Promise.resolve('vazio')])).toBe('vazio');
  });

  test('[RELAY-BUS-U04] a command taken and never answered comes back as silence when the time runs out', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const waiting = relay.next('ui-1', 25_000);
    const replied = relay.send(COMMAND, LIMITS);
    await waiting;
    await clock.elapse();
    expect(await replied).toStrictEqual({
      text: 'O navegador não respondeu a tempo (a interface pode ter fechado ou perdido a conexão). Tente de novo.',
    });
  });

  test('[RELAY-BUS-U05] a wait with nothing to do ends empty; a new wait of the same interface ends the old one', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const old = relay.next('ui-1', 25_000);
    const fresh = relay.next('ui-1', 25_000);
    expect(await old).toBe(null);
    await clock.elapse();
    expect(await fresh).toBe(null);
  });

  test('[RELAY-BUS-U06] an interface is present while it waits and for a while after it waited; before any, none', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    expect(relay.present()).toBe(false);
    const waiting = relay.next('ui-1', 25_000);
    expect(relay.present()).toBe(true);
    await clock.elapse();
    await waiting;
    expect(relay.present()).toBe(true);
  });
});
