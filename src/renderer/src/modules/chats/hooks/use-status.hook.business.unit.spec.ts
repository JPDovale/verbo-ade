import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { chatsEvents, type chatsContract } from '../../../../../shared/contracts/chats.contract';
import { metricsEvents } from '../../../../../shared/contracts/metrics.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { ok } from '../../../../../shared/kernel/result';
import type { OutputOf } from '../../../../../shared/kernel/contract';
import { useStatus } from './use-status.hook';

/** A situação de um chat, como o servidor a dá. */
type ChatStatus = OutputOf<typeof chatsContract.statuses>['chats'][number];

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

const runtime = {
  provider: 'harness',
  model: 'large',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;
const person = {
  id: 'pessoa',
  title: 'Pessoa',
  runtime,
  createdAt: '2026-11-26T10:00:00.000Z',
  subject: { kind: 'agent', slug: 'vega' },
} as const;
const quiet = { id: 'quieto', title: 'Quieto', runtime, createdAt: '2026-11-26T10:00:00.000Z' };
const asking: ChatStatus = {
  id: 'pessoa',
  status: 'question',
  busy: true,
  blocked: 'busy',
  lastAt: '2026-11-26T11:00:00.000Z',
};

/** A ponte com o servidor respondendo os estados dados, anotando cada pedido. */
function answering(answers: { chats: ChatStatus[] }[]): unknown[] {
  const asks: unknown[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel) => {
      asks.push(channel);
      return Promise.resolve(ok(answers[Math.min(asks.length, answers.length) - 1]));
    },
    bus.subscribe,
  );
  return asks;
}

describe('useStatus', () => {
  test('[USESTA-BUS-U01] shows the state the server gives each conversation; one it has not counted is read', async () => {
    answering([{ chats: [asking] }]);
    const { result, unmount } = renderHook(() => useStatus());
    await waitFor(() => expect(result.current(person)).toStrictEqual(asking));
    expect(result.current(quiet)).toStrictEqual({
      id: 'quieto',
      status: 'read',
      busy: false,
      blocked: null,
      lastAt: '2026-11-26T10:00:00.000Z',
    });
    unmount();
  });

  test('[USESTA-BUS-U02] reads again when a chat or the pull requests change', async () => {
    const working = { ...asking, status: 'working' as const };
    const asks = answering([{ chats: [asking] }, { chats: [working] }, { chats: [working] }]);
    const { result, unmount } = renderHook(() => useStatus());
    await waitFor(() => expect(result.current(person).status).toBe('question'));
    act(() => bus.emit(chatsEvents.changed.channel, { id: 'pessoa' }));
    await waitFor(() => expect(result.current(person).status).toBe('working'));
    act(() => bus.emit(metricsEvents.changed.channel, {}));
    await waitFor(() => expect(asks).toStrictEqual(Array(3).fill('chats:statuses')));
    unmount();
  });
});
