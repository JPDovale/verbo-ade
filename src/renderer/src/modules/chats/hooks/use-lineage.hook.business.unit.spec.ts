import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useLineage } from './use-lineage.hook';

const runtime: Chat['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};

/** Um chat com o id dado, nascido no minuto dado. */
function chatOf(id: string, minute: number, extra: Partial<Chat> = {}): Chat {
  return {
    id,
    title: id,
    runtime,
    createdAt: `2026-11-26T10:0${minute}:00.000Z`,
    ...extra,
  };
}

const lead = chatOf('lead', 0, { subject: { kind: 'agent', slug: 'revisor' } });
const plain = chatOf('plain', 0);
const delegated = chatOf('delegated', 1, { parent: 'lead' });
const helper = chatOf('helper', 2, { subagent: { caller: 'delegated', label: 'Explorer' } });
const stranger = chatOf('stranger', 3);
const list = [lead, plain, delegated, helper, stranger];

describe('useLineage', () => {
  test('[USELIN-BUS-U01] the lineage of a chat holds it and every chat born from it, at any level; only an agent chat counts its own', () => {
    const { result } = renderHook(() => useLineage());
    const { lineageOf, benchedWith } = result.current;
    expect(lineageOf(lead, list).map((one) => one.id)).toStrictEqual([
      'lead',
      'delegated',
      'helper',
    ]);
    expect(benchedWith(lead, list).map((one) => one.id)).toStrictEqual([
      'lead',
      'delegated',
      'helper',
    ]);
    expect(
      benchedWith(plain, [...list, chatOf('called', 4, { parent: 'plain' })]).map((one) => one.id),
    ).toStrictEqual(['plain']);
  });

  test('[USELIN-BUS-U02] the context windows: the newest reading of the history with the size the chat.md knows; an agent chat adds each chat born from it, even with no reading', () => {
    const { result } = renderHook(() => useLineage());
    const { contextsOf } = result.current;
    const saved = { at: '2026-11-26T10:00:05.000Z', used: 10, limit: 200 };
    const usage = { type: 'usage', at: '2026-11-26T10:00:09.000Z', used: 50 } as const;
    expect(contextsOf({ ...plain, context: saved }, [], [usage])).toStrictEqual([
      { chat: 'plain', context: { at: usage.at, used: 50, limit: 200 } },
    ]);
    expect(contextsOf(plain, list, [])).toStrictEqual([]);
    expect(contextsOf(lead, [{ ...lead, context: saved }, delegated], [])).toStrictEqual([
      { chat: 'lead', context: saved },
      { chat: 'delegated', context: undefined },
    ]);
  });

  test('[USELIN-BUS-U03] a chat is of a room when it got a task or has others working for it', () => {
    const { result } = renderHook(() => useLineage());
    const { isRoom } = result.current;
    expect(isRoom(delegated, [])).toBe(true);
    expect(isRoom(lead, [delegated])).toBe(true);
    expect(isRoom(plain, [])).toBe(false);
  });
});
