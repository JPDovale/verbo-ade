import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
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

describe('AnswerHandler (contract)', () => {
  test('[ANSWER-CTR-U01] serves the answer operation of the browser contract', () => {
    const relay = new RelayRepository(new FixedMock());
    expect(new AnswerHandler(new AnswerService(relay)).contract).toBe(browserContract.answer);
  });

  test('[ANSWER-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const relay = new RelayRepository(new FixedMock());
    const waiting = new WaitService(relay).execute('ui-1');
    void relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(await waiting).toStrictEqual({ ok: true, value: COMMAND });
    const handler = new AnswerHandler(new AnswerService(relay));
    expect(await dispatch(handler, { id: 'loja-t1', reply: { text: 'ok' } })).toStrictEqual({
      ok: true,
      value: { delivered: true },
    });
  });
});
