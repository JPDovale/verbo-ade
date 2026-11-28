import { describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { AnswerService } from '../services/answer.service';
import { WaitService } from '../services/wait.service';
import { AnswerHandler } from './answer.handler';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  tab: 'b1',
  action: { kind: 'click', ref: 'e2' },
};

describe('AnswerHandler (validation)', () => {
  test('[ANSWER-VAL-U01] refuses a reply out of the contract, and the command keeps waiting', async () => {
    const relay = new RelayRepository(new FixedMock());
    const waiting = new WaitService(relay).execute('ui-1');
    const replied = relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(await waiting).toStrictEqual({ ok: true, value: COMMAND });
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
