import { describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { MachineState } from '../../../shared/providers/fleet/fleet.provider';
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

const HERE: MachineState = {
  id: 'local',
  name: 'aqui',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server: null,
  focused: true,
};

const FAR: MachineState = { ...HERE, id: 'forja', name: 'Forja', local: false, focused: false };

const RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;

/** O que a forja responde: um chat da API pedindo uma aprovação. */
const FORJA = {
  'forja chats:list': [
    ok({
      chats: [
        {
          id: 'a',
          title: 'A',
          runtime: RUNTIME,
          createdAt: '2026-12-17T09:00:00.000Z',
          project: '/srv/api',
        },
      ],
      invalid: [],
    }),
  ],
  'forja chats:statuses': [
    ok({
      chats: [
        {
          id: 'a',
          status: 'approval',
          busy: false,
          blocked: null,
          lastAt: '2026-12-17T09:00:00.000Z',
        },
      ],
    }),
  ],
  'forja projects:list': [
    ok({ projects: [{ path: '/srv/api', name: 'API', person: null }], invalid: [] }),
  ],
  'forja sandboxes:list': [ok({ sandboxes: [], limits: {} })],
};

describe('MarksHandler', () => {
  test('[MARKS-BUS-U01] answers what is known of each machine at once, and a machine never read starts being read', async () => {
    const fleet = new Fleet({ states: ok([HERE, FAR]), replies: FORJA });
    const ipc = new RecordedMock();
    const handler = new MarksHandler(new MarksService(fleet, ipc, new EndlessMock([5_000])));
    expect(await handler.handle()).toStrictEqual(ok({ machines: [] }));
    expect(fleet.calls).toStrictEqual([
      ['call', 'local', 'chats:list', {}],
      ['call', 'local', 'chats:statuses', {}],
      ['call', 'local', 'projects:list', {}],
      ['call', 'local', 'sandboxes:list', {}],
      ['call', 'forja', 'chats:list', {}],
      ['call', 'forja', 'chats:statuses', {}],
      ['call', 'forja', 'projects:list', {}],
      ['call', 'forja', 'sandboxes:list', {}],
    ]);
    await settle();
    expect(ipc.sent).toStrictEqual([{ channel: 'remotes:marked', data: {} }]);
    expect(await handler.handle()).toStrictEqual(
      ok({
        machines: [
          {
            machine: 'forja',
            status: 'approval',
            contexts: [{ key: '/srv/api', status: 'approval' }],
          },
        ],
      }),
    );
    expect(fleet.calls).toHaveLength(8);
  });

  test('[MARKS-BUS-U02] with the list of machines unreadable, answers why', async () => {
    const states = fail({ code: 'io-failed', message: 'Sem frota.' });
    const handler = new MarksHandler(
      new MarksService(new Fleet({ states }), new RecordedMock(), new EndlessMock([5_000])),
    );
    expect(await handler.handle()).toStrictEqual(states);
  });
});
