import { describe, expect, test } from 'vitest';
import { background, cycle } from './background';

/** Deixa as promessas pendentes andarem (algumas dezenas de voltas da fila de microtarefas). */
async function settle(): Promise<void> {
  await Array.from({ length: 50 }).reduce<Promise<void>>(
    (previous) => previous.then(() => Promise.resolve()),
    Promise.resolve(),
  );
}

describe('background', () => {
  test('[BACKGR-BUS-U01] a task that rejects goes to failed instead of escaping', async () => {
    const failed: unknown[] = [];
    const error = new Error('caiu');
    background(
      () => Promise.reject(error),
      (problem) => failed.push(problem),
    );
    await settle();
    expect(failed).toStrictEqual([error]);
  });

  test('[BACKGR-BUS-U02] a task that throws while being built also goes to failed', async () => {
    const failed: unknown[] = [];
    const error = new Error('nem começou');
    background(
      () => {
        throw error;
      },
      (problem) => failed.push(problem),
    );
    await settle();
    expect(failed).toStrictEqual([error]);
  });

  test('[BACKGR-BUS-U03] a task that ends well reports nothing', async () => {
    const failed: unknown[] = [];
    const done: string[] = [];
    background(
      () => {
        done.push('feito');
        return Promise.resolve();
      },
      (problem) => failed.push(problem),
    );
    await settle();
    expect([done, failed]).toStrictEqual([['feito'], []]);
  });

  test('[BACKGR-BUS-U06] the task starts right away, before background returns', () => {
    const done: string[] = [];
    background(
      () => {
        done.push('começou');
        return Promise.resolve();
      },
      () => done.push('falhou'),
    );
    expect(done).toStrictEqual(['começou']);
  });
});

describe('cycle', () => {
  test('[BACKGR-BUS-U04] a step that throws is reported, rests and the loop goes on until stopped', async () => {
    const stop = new AbortController();
    const steps: string[] = [];
    const failed: unknown[] = [];
    const error = new Error('passo ruim');
    const script = [
      () => Promise.reject(error),
      () => Promise.resolve(steps.push('segundo')),
      () => Promise.resolve(stop.abort()),
    ];
    cycle({
      step: () => (script.shift() ?? (() => Promise.resolve()))(),
      rest: () => Promise.resolve(steps.push('descanso')),
      stop: stop.signal,
      failed: (problem) => failed.push(problem),
    });
    await settle();
    expect([steps, failed, script.length]).toStrictEqual([['descanso', 'segundo'], [error], 0]);
  });

  test('[BACKGR-BUS-U05] an aborted loop runs no step', async () => {
    const stop = new AbortController();
    stop.abort();
    const steps: string[] = [];
    cycle({
      step: () => Promise.resolve(steps.push('passo')),
      rest: () => Promise.resolve(),
      stop: stop.signal,
      failed: () => steps.push('falhou'),
    });
    await settle();
    expect(steps).toStrictEqual([]);
  });
});
