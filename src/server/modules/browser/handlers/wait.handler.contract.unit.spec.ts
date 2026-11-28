import { describe, expect, test } from 'vitest';
import { browserContract } from '../../../../shared/contracts/browser.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('WaitHandler (contract)', () => {
  test('[WAIT0-CTR-U01] serves the wait operation of the browser contract', () => {
    const relay = new RelayRepository(new FixedMock());
    expect(new WaitHandler(new WaitService(relay)).contract).toBe(browserContract.wait);
  });

  test('[WAIT0-CTR-U02] what comes back through the IPC is the output of the contract: the command, or null', async () => {
    const clock = new FixedMock();
    const relay = new RelayRepository(clock);
    const handler = new WaitHandler(new WaitService(relay));
    const waiting = dispatch(handler, { pilot: 'ui-1' });
    void relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(await waiting).toStrictEqual({ ok: true, value: COMMAND });
    new AnswerService(relay).execute('loja-t1', { text: 'ok' });
    const empty = dispatch(handler, { pilot: 'ui-1' });
    await clock.elapse();
    expect(await empty).toStrictEqual({ ok: true, value: null });
  });
});
