import { describe, expect, test } from 'vitest';
import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { ScriptedMock as Fleet } from '../../../shared/providers/fleet/mocks/scripted.mock';
import { RecordedMock } from '../../../shared/providers/ipc/mocks/recorded.mock';
import { EndlessMock } from '../../../shared/providers/timer/mocks/endless.mock';
import { MarksService } from '../services/marks.service';
import { MarksHandler } from './marks.handler';

/** Deixa rodar tudo o que já está na fila das promessas (sem esperar tempo nenhum). */
function settle(): Promise<void> {
  return new Promise<void>((done) => {
    setImmediate(() => {
      done();
    });
  });
}

const RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;

/** Um chat da loja e um da Pessoal, cada um esperando a pessoa. */
const CHATS = ok({
  chats: [
    {
      id: 'a',
      title: 'A',
      runtime: RUNTIME,
      createdAt: '2026-12-17T09:00:00.000Z',
      project: '/srv/loja',
    },
    { id: 'b', title: 'B', runtime: RUNTIME, createdAt: '2026-12-17T09:00:00.000Z' },
  ],
  invalid: [],
});

const STATUSES = ok({
  chats: [
    { id: 'a', status: 'question', busy: false, blocked: null, lastAt: '2026-12-17T09:00:00.000Z' },
    { id: 'b', status: 'unread', busy: false, blocked: null, lastAt: '2026-12-17T09:00:00.000Z' },
  ],
});

describe('MarksHandler (contract)', () => {
  test('[MARKS-CTR-U01] serves the marks operation of the remotes contract', () => {
    const service = new MarksService(new Fleet(), new RecordedMock(), new EndlessMock([5_000]));
    expect(new MarksHandler(service).contract).toBe(remotesContract.marks);
  });

  test('[MARKS-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const fleet = new Fleet({
      replies: {
        'local chats:list': [CHATS],
        'local chats:statuses': [STATUSES],
        'local projects:list': [
          ok({ projects: [{ path: '/srv/loja', name: 'Loja', person: null }], invalid: [] }),
        ],
        'local sandboxes:list': [ok({ sandboxes: [], limits: {} })],
      },
    });
    const handler = new MarksHandler(
      new MarksService(fleet, new RecordedMock(), new EndlessMock([5_000])),
    );
    expect(await dispatch(handler, {})).toStrictEqual({ ok: true, value: { machines: [] } });
    await settle();
    expect(await dispatch(handler, {})).toStrictEqual({
      ok: true,
      value: {
        machines: [
          {
            machine: 'local',
            status: 'question',
            contexts: [
              { key: '', status: 'unread' },
              { key: '/srv/loja', status: 'question' },
            ],
          },
        ],
      },
    });
  });
});
