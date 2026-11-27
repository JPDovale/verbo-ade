import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { Conversation } from './use-conversation.hook';
import { useSession } from './use-session.hook';

const work: Connection = {
  id: 'codex-trabalho',
  provider: 'codex',
  label: 'Trabalho',
  auth: 'api-key',
};
const runtime = {
  provider: 'codex' as const,
  model: 'gpt-6-luna',
  reasoningEffort: 'low' as const,
  approvalPolicy: 'never' as const,
  sandbox: 'read-only' as const,
};
const at = '2026-11-26T10:00:00.000Z';

/** Uma conversa já lida, com os eventos dados. */
function ready(
  events: Extract<Conversation['state'], { status: 'ready' }>['history']['events'],
): Conversation {
  return {
    state: {
      status: 'ready',
      history: {
        chat: { id: 'a', title: 'Oi', runtime, createdAt: at },
        events,
        connection: 'codex-trabalho',
        running: false,
        partial: null,
        pending: null,
      },
    },
    running: false,
    send: () => Promise.resolve({ code: 'not-here', message: 'Só a sessão é testada.' }),
    stop: () => Promise.resolve(),
    answer: () => Promise.resolve(),
  };
}

describe('useSession', () => {
  test('[CHSESH-BUS-U01] the opened chat brings its selectors, its last use of the context window and the change for the next message', () => {
    const conversation = ready([
      { type: 'usage', at, used: 10, limit: 100 },
      { type: 'usage', at, used: 40, limit: 100 },
    ]);
    const { result } = renderHook(() => useSession('a', conversation, [work]));
    expect(result.current.session?.usage).toStrictEqual({
      type: 'usage',
      at,
      used: 40,
      limit: 100,
    });
    expect(result.current.session?.choices.account).toBe('codex-trabalho');
    expect(result.current.change).toStrictEqual({
      runtime: { ...runtime, networkAccess: false, webSearch: 'disabled' },
      connection: 'codex-trabalho',
    });
  });

  test('[CHSESH-BUS-U02] before the history of the chat arrives, or with no account, there is no session or no change', () => {
    const loading: Conversation = { ...ready([]), state: { status: 'loading' } };
    expect(renderHook(() => useSession('a', loading, [work])).result.current.session).toBe(
      undefined,
    );
    expect(renderHook(() => useSession('a', ready([]), [])).result.current.change).toBe(undefined);
    expect(renderHook(() => useSession('a', ready([]), [work])).result.current.session?.usage).toBe(
      undefined,
    );
  });
});
