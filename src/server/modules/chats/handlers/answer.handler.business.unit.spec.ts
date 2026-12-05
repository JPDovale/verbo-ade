import { describe, expect, test } from 'vitest';
import { TurnsRepository } from '../repositories/turns.repository';
import { AnswerService } from '../services/answer.service';
import { AnswerHandler } from './answer.handler';

describe('AnswerHandler', () => {
  test('[CHANSH-BUS-U01] answers the request of the turn through the service', async () => {
    const turns = new TurnsRepository();
    turns.start('c1');
    const answered = turns.hold('c1', {
      kind: 'questions',
      questions: [{ question: 'Qual?', header: 'Banco', options: [], multiSelect: false }],
    })?.answer;
    const answer = { kind: 'questions' as const, answers: { 'Qual?': 'Postgres' } };
    expect(
      await new AnswerHandler(new AnswerService(turns)).handle({ id: 'c1', ask: 'ask-1', answer }),
    ).toStrictEqual({ ok: true, value: { id: 'c1', answered: true } });
    expect(await answered).toStrictEqual(answer);
  });
});
