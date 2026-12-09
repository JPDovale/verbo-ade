import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { useAskerName } from './use-asker-name.hook';

const shop = '/home/ana/loja';
const mine: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit'],
  requester: null,
  status: 'queued',
  slot: null,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: null,
  finished: null,
  results: [],
  error: null,
};
const reviewer: Agent = {
  slug: 'revisor',
  name: 'Revisor',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'sonnet',
    effort: 'low',
    permissionMode: 'plan',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};

describe('useAskerName', () => {
  test('[PJASKN-BUS-U01] the person, a known agent by its name, an unknown one by the slug kept in the run, and a chat without an agent', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useAskerName([reviewer]));
    const nameOf = result.current;
    expect(
      [
        mine,
        { ...mine, requester: 'chat-1', agent: 'revisor' },
        { ...mine, requester: 'chat-2', agent: 'vega' },
        { ...mine, requester: 'chat-3' },
      ].map(nameOf),
    ).toStrictEqual(['You', 'Revisor', 'vega', 'A conversation']);
  });

  test('[PJASKN-BUS-U02] in Portuguese, the person and a chat without an agent are said in it', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useAskerName([]));
    expect([mine, { ...mine, requester: 'chat-3' }].map(result.current)).toStrictEqual([
      'Você',
      'Uma conversa',
    ]);
    document.documentElement.lang = 'en';
  });
});
