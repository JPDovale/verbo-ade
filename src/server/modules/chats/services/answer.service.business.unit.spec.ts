import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { AnswerService } from './answer.service';

describe('AnswerService', () => {
  test('[CHANSS-BUS-U01] delivers the answer to the request the turn is waiting on', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const answered = turns.hold('c1', { kind: 'permission', tool: 'Bash', input: 'ls' })?.answer;
    const recorded: string[] = [];
    const service = new AnswerService(turns, { humanAnswer: (id) => recorded.push(id) });
    const answer = { kind: 'permission' as const, decision: 'deny' as const };
    expect(service.execute({ id: 'c1', ask: 'ask-1', answer })).toStrictEqual({
      ok: true,
      value: { id: 'c1', answered: true },
    });
    expect(await answered).toStrictEqual(answer);
    expect(service.execute({ id: 'c1', ask: 'ask-1', answer })).toStrictEqual({
      ok: true,
      value: { id: 'c1', answered: false },
    });
    expect(recorded).toStrictEqual(['c1']);
  });

  test('[CHANSS-BUS-U02] a request no longer waiting is not answered', () => {
    const service = new AnswerService(new TurnsRepository());
    const answer = { kind: 'permission' as const, decision: 'allow' as const };
    expect(service.execute({ id: 'c1', ask: 'ask-1', answer })).toStrictEqual({
      ok: true,
      value: { id: 'c1', answered: false },
    });
  });
});
