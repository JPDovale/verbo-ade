import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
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
function piloted() {
  const transport = new RecordedMock();
  const relay = new RelayRepository(transport);
  transport.arrive(CAPABILITIES.pilot, 'ui-1');
  const sent = () => transport.published.map((item) => item.data).at(-1);
  return { relay, sent };
}

describe('AnswerHandler (validation)', () => {
  test('[ANSWER-VAL-U01] refuses a reply out of the contract, and the command keeps waiting', async () => {
    const { relay, sent } = piloted();
    const replied = relay.expect(COMMAND.id);
    expect(relay.dispatch(COMMAND)).toBe(true);
    expect(sent()).toStrictEqual({ pilot: 'ui-1', command: COMMAND });
    const handler = new AnswerHandler(new AnswerService(relay));
    expect(await dispatch(handler, { id: 'loja-t1', reply: { image: 'x' } })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'reply.text: Invalid input: expected string, received undefined; reply.image: Invalid input: expected object, received string',
      },
    });
    expect(new AnswerService(relay).execute('loja-t1', { text: 'ok' })).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(await replied).toStrictEqual({ text: 'ok' });
  });
});
