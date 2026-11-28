import { describe, expect, test } from 'vitest';
import type { BrowserCommand } from '../../../../shared/schemas/browser.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { AnswerService } from '../services/answer.service';
import { WaitService } from '../services/wait.service';
import { WaitHandler } from './wait.handler';

const COMMAND: BrowserCommand = {
  id: 'loja-t1',
  owner: { chat: 'loja', title: 'Conferir a loja' },
  tab: 'b1',
  action: { kind: 'click', ref: 'e2' },
};

describe('WaitHandler', () => {
  test('[WAIT0-BUS-U01] the interface gets the next command to the browser', async () => {
    const relay = new RelayRepository(new FixedMock());
    const waiting = new WaitHandler(new WaitService(relay)).handle({ pilot: 'ui-1' });
    void relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(await waiting).toStrictEqual({ ok: true, value: COMMAND });
    expect(new AnswerService(relay).execute('loja-t1', { text: 'ok' })).toStrictEqual({
      ok: true,
      value: true,
    });
  });
});
