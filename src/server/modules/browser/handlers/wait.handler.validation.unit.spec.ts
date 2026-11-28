import { describe, expect, test } from 'vitest';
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

describe('WaitHandler (validation)', () => {
  test('[WAIT0-VAL-U01] refuses an interface id out of the contract, and takes no command', async () => {
    const relay = new RelayRepository(new FixedMock());
    void relay.send(COMMAND, { grace: 5000, reply: 90_000 });
    expect(
      await dispatch(new WaitHandler(new WaitService(relay)), { pilot: 'UI 1' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'pilot: O id de uma interface.' },
    });
    expect(await new WaitService(relay).execute('ui-1')).toStrictEqual({
      ok: true,
      value: COMMAND,
    });
    expect(new AnswerService(relay).execute('loja-t1', { text: 'ok' })).toStrictEqual({
      ok: true,
      value: true,
    });
  });
});
