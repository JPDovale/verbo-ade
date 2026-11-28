import { describe, expect, test } from 'vitest';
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

describe('AnswerHandler', () => {
  test('[ANSWER-BUS-U01] delivers the reply to the command waiting for it; a second time, nobody waits', async () => {
    const relay = new RelayRepository(new FixedMock());
    const waiting = new WaitService(relay).execute('ui-1');
    const replied = relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(await waiting).toStrictEqual({ ok: true, value: COMMAND });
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
