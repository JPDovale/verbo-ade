import { describe, expect, test } from 'vitest';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { CAPABILITIES } from '../../../../shared/schemas/wire.schema';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { AnswerService } from '../services/answer.service';
import { AnswerHandler } from './answer.handler';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  tab: 'b1',
  action: { kind: 'click', ref: 'e2' },
};

/** Um revezamento com uma interface piloto (`ui-1`) e o último pedido que foi a ela. */
function piloted(clock = new FixedMock()) {
  const transport = new RecordedMock();
  const relay = new RelayRepository(clock, transport);
  transport.arrive(CAPABILITIES.pilot, 'ui-1');
  const sent = () => transport.published.map((item) => item.data).at(-1);
  return { relay, sent };
}

describe('AnswerHandler', () => {
  test('[ANSWER-BUS-U01] delivers the reply to the command waiting for it; a second time, nobody waits', async () => {
    const { relay, sent } = piloted();
    const replied = relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(sent()).toStrictEqual({ pilot: 'ui-1', command: COMMAND });
    const handler = new AnswerHandler(new AnswerService(relay));
    const reply = { text: 'Clicou em e2.' };
    expect(await handler.handle({ id: 'loja-t1', reply })).toStrictEqual({
      ok: true,
      value: { delivered: true },
    });
    expect(await replied).toStrictEqual(reply);
    expect(await handler.handle({ id: 'loja-t1', reply })).toStrictEqual({
      ok: true,
      value: { delivered: false },
    });
  });
});
