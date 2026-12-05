import { describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RelayRepository } from '../repositories/relay.repository';
import { AnswerService } from './answer.service';

describe('AnswerService', () => {
  test('[ANSW0-BUS-U01] delivers the answer to the command waiting for it, and only once', async () => {
    const relay = new RelayRepository(new FixedMock(), new RecordedMock());
    const command = {
      id: 'loja-t1',
      owner: { chat: 'loja', title: '' },
      action: { kind: 'tabs' as const },
    };
    const replied = relay.send(command, { grace: 5000, reply: 90_000 });
    const answers = new AnswerService(relay);
    expect(answers.execute('loja-t1', { text: 'Abas (0)' })).toStrictEqual({
      ok: true,
      value: true,
    });
    expect(await replied).toStrictEqual({ text: 'Abas (0)' });
    expect(answers.execute('loja-t1', { text: 'Abas (0)' })).toStrictEqual({
      ok: true,
      value: false,
    });
  });
});
