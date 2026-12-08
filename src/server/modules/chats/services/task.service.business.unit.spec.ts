import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, Launch, Reply } from '../../../../shared/schemas/chat.schema';
import { TaskService } from './task.service';

const AT = '2026-11-28T00:00:00.000Z';

function chatOf(extra: Partial<Chat> = {}): Chat {
  return {
    id: 'chat',
    title: 'Tarefa',
    createdAt: AT,
    subject: { kind: 'agent', slug: 'dev' },
    runtime: {
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'never',
      sandbox: 'workspace-write',
    },
    ...extra,
  };
}

const done: Reply = { ok: true, text: 'feito' };
const begun = (): Promise<Result<Promise<Result<Reply, AppError>>, AppError>> =>
  Promise.resolve(ok(Promise.resolve(ok(done))));
const launch: Launch = () => begun();

/** As rodadas dos evals, anotando quem passou por elas e devolvendo o resultado delas. */
function world(chat: Chat = chatOf()) {
  const evaluated: string[] = [];
  const tasks = new TaskService(
    {
      execute: async (id, first) => {
        evaluated.push(id);
        await first;
        return ok({ ok: true, text: 'avaliado' });
      },
    },
    { read: () => ok(chat) },
  );
  return { tasks, evaluated };
}

describe('TaskService', () => {
  test('[TASK-BUS-U01] a call from whoever delegates goes through the eval rounds', async () => {
    const { tasks, evaluated } = world();
    const started = await tasks.execute('chat', begun, launch, { caller: 'person' });
    expect(started.ok && (await started.value)).toStrictEqual(ok({ ok: true, text: 'avaliado' }));
    expect(evaluated).toStrictEqual(['chat']);
  });

  test('[TASK-BUS-U02] a message from the person is just the turn, without eval rounds', async () => {
    const { tasks, evaluated } = world();
    const started = await tasks.execute('chat', begun, launch, 'send');
    expect(started.ok && (await started.value)).toStrictEqual(ok(done));
    expect(evaluated).toStrictEqual([]);
  });

  test('[TASK-BUS-U03] a resumed turn goes back to the rounds only in a delegated agent chat', async () => {
    const delegated = world(chatOf({ parent: 'person' }));
    const resumed = await delegated.tasks.execute('chat', begun, launch, 'recover');
    expect(resumed.ok && (await resumed.value)).toStrictEqual(ok({ ok: true, text: 'avaliado' }));
    expect(delegated.evaluated).toStrictEqual(['chat']);
    const own = world();
    const back = await own.tasks.execute('chat', begun, launch, 'recover');
    expect(back.ok && (await back.value)).toStrictEqual(ok(done));
    expect(own.evaluated).toStrictEqual([]);
  });

  test('[TASK-BUS-U04] a turn that does not start comes back as it is, without rounds', async () => {
    const { tasks, evaluated } = world();
    const busy = fail({ code: 'busy', message: 'ocupado' });
    const started = await tasks.execute('chat', () => Promise.resolve(busy), launch, {
      caller: 'person',
    });
    expect(started).toStrictEqual(busy);
    expect(evaluated).toStrictEqual([]);
  });
});
