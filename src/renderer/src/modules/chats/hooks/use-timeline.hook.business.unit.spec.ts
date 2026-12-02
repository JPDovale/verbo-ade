import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat, ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useTimeline, type Segment } from './use-timeline.hook';

const runtime: Chat['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const person: Chat = { id: 'pessoa', title: 'Entregar', runtime, createdAt: '2026-11-26' };
const lead: Chat = {
  ...person,
  id: 'lider',
  parent: 'pessoa',
  subject: { kind: 'agent', slug: 'polaris' },
};
const maker: Chat = {
  ...person,
  id: 'autor',
  parent: 'lider',
  subject: { kind: 'agent', slug: 'rigel' },
};

function at(second: number): string {
  return `2026-11-26T10:00:${String(second).padStart(2, '0')}.000Z`;
}
function user(second: number, text: string): ChatEvent {
  return { type: 'user', at: at(second), text, images: [] };
}
function said(second: number, text: string): ChatEvent {
  return { type: 'text', at: at(second), text };
}
function tool(second: number, call: string, name: string, input: string): ChatEvent {
  return { type: 'tool', at: at(second), call, name, input };
}
function result(second: number, call: string): ChatEvent {
  return { type: 'result', at: at(second), call, ok: true, summary: 'ok' };
}
function evals(second: number): ChatEvent {
  return { type: 'evals', at: at(second), round: 1, of: 2, results: [] };
}
function usage(second: number): ChatEvent {
  return { type: 'usage', at: at(second), used: 10 };
}
function end(second: number): ChatEvent {
  return { type: 'end', at: at(second), ok: true };
}

/** O que um trecho pode ter, de qualquer tipo. */
interface Shown {
  readonly kind: string;
  readonly chat?: Chat;
  readonly from?: Chat;
  readonly to?: Chat;
  readonly event?: { readonly text: string };
  readonly events?: readonly ChatEvent[];
}

/** Um trecho numa linha: o tipo, de quem, para quem e o que tem dentro. */
function line(segment: Segment): string {
  const { kind, chat, from, to, event, events }: Shown = segment;
  const types = events?.map((one) => one.type).join(',');
  return [kind, chat?.id, from?.id, to?.id, event?.text, types].filter(Boolean).join(' ');
}

describe('useTimeline', () => {
  test('[USETIM-BUS-U01] puts the conversations in the order things happened: each delegation becomes a message between agents, and its tool call and result disappear', () => {
    const parts = [
      {
        chat: person,
        events: [
          user(0, 'Entregue'),
          tool(1, 'a', 'mcp__verbo__delegate', '{"agent":"polaris","task":"Coordene'),
          result(3, 'a'),
          said(4, 'Passei ao líder'),
          end(5),
        ],
      },
      {
        chat: lead,
        events: [
          user(2, 'Coordene'),
          said(6, 'Vou pedir'),
          tool(7, 'b', 'verbo.delegate', '{"agent":"rigel","task":"Faça"}'),
          result(12, 'b'),
          said(13, 'Pronto'),
        ],
      },
      {
        chat: maker,
        events: [
          user(8, 'Faça'),
          tool(9, 'c', 'command', 'ls'),
          result(10, 'c'),
          said(11, 'Feito'),
        ],
      },
    ];
    const { result: timeline } = renderHook(() => useTimeline(parts));
    expect(timeline.current.map(line)).toStrictEqual([
      'person pessoa Entregue',
      'message pessoa lider Coordene',
      'turn pessoa text',
      'turn lider text',
      'message lider autor Faça',
      'turn autor tool,result,text',
      'turn lider text',
    ]);
  });

  test('[USETIM-BUS-U02] a refused delegation keeps showing as a tool; resuming a conversation by its id is a message too', () => {
    const parts = [
      {
        chat: person,
        events: [
          user(0, 'Vá'),
          tool(1, 'a', 'delegate', '{"agent":"ninguem","task":"x"}'),
          result(2, 'a'),
          tool(3, 'b', 'mcp__verbo__continue_agent', '{"conversation":"autor","message":"Siga"}'),
          result(5, 'b'),
        ],
      },
      { chat: maker, events: [user(4, 'Siga')] },
    ];
    const { result: timeline } = renderHook(() => useTimeline(parts));
    expect(timeline.current.map(line)).toStrictEqual([
      'person pessoa Vá',
      'turn pessoa tool,result',
      'message pessoa autor Siga',
    ]);
  });

  test('[USETIM-BUS-U03] the work sent back after failed evals is nobody speaking: the round stays with the agent; a message with no call comes from who delegated', () => {
    const parts = [
      { chat: person, events: [user(0, 'Vá')] },
      { chat: lead, events: [user(1, 'Coordene')] },
      {
        chat: maker,
        events: [user(2, 'Faça'), evals(3), user(4, 'Os evals falharam'), usage(5)],
      },
    ];
    const { result: timeline } = renderHook(() => useTimeline(parts));
    expect(timeline.current.map(line)).toStrictEqual([
      'person pessoa Vá',
      'message pessoa lider Coordene',
      'message lider autor Faça',
      'turn autor evals',
    ]);
  });

  test('[USETIM-BUS-U90] for who leads, the tasks come from who asked, without showing that conversation; what the person writes is theirs', () => {
    const parts = [
      { chat: lead, events: [user(2, 'Coordene'), said(3, 'Feito'), user(7, 'E agora?')] },
    ];
    const caller = {
      chat: person,
      events: [user(0, 'Entregue'), tool(1, 'a', 'delegate', '{"agent":"polaris"}'), said(9, 'x')],
    };
    const { result: timeline } = renderHook(() => useTimeline(parts, caller));
    expect(timeline.current.map(line)).toStrictEqual([
      'message pessoa lider Coordene',
      'turn lider text',
      'person lider E agora?',
    ]);
  });

  test('[USETIM-BUS-U91] empty thinking does not show, and the commands of agents working at once stay together', () => {
    const empty: ChatEvent = { type: 'reasoning', at: at(1), text: '' };
    const parts = [
      {
        chat: person,
        events: [empty, tool(2, 'a', 'command', 'ls'), tool(4, 'b', 'command', 'x')],
      },
      { chat: maker, events: [tool(3, 'c', 'command', 'pwd'), said(5, 'Feito')] },
    ];
    const { result: timeline } = renderHook(() => useTimeline(parts));
    expect(timeline.current.map(line)).toStrictEqual([
      'turn pessoa tool,tool',
      'turn autor tool,text',
    ]);
  });

  test('[USETIM-BUS-U04] each part a run_subagents call hands out is a message to its subagent, and the call disappears; a message after the call ended is not its own', () => {
    const one: Chat = { ...person, id: 'parte-1', subagent: { caller: 'pessoa', label: 'um' } };
    const two: Chat = { ...person, id: 'parte-2', subagent: { caller: 'pessoa', label: 'dois' } };
    const parts = [
      {
        chat: person,
        events: [
          user(0, 'Divida'),
          tool(1, 'a', 'mcp__verbo__run_subagents', '{"subagents":[{"label":"um"'),
          result(6, 'a'),
          said(7, 'Juntei'),
        ],
      },
      { chat: one, events: [user(2, 'Faça um'), said(4, 'Um feito'), user(9, 'De novo')] },
      { chat: two, events: [user(3, 'Faça dois'), said(5, 'Dois feito')] },
    ];
    const { result: timeline } = renderHook(() => useTimeline(parts));
    expect(timeline.current.map(line)).toStrictEqual([
      'person pessoa Divida',
      'message pessoa parte-1 Faça um',
      'message pessoa parte-2 Faça dois',
      'turn parte-1 text',
      'turn parte-2 text',
      'turn pessoa text',
      'person parte-1 De novo',
    ]);
  });

  test('[USETIM-BUS-U05] while run_subagents still waits, every message its subagents receive comes from the caller; a call that reached no one keeps showing', () => {
    const one: Chat = { ...person, id: 'parte-1', subagent: { caller: 'pessoa', label: 'um' } };
    const parts = [
      {
        chat: person,
        events: [
          tool(0, 'a', 'verbo.run_subagents', '{"subagents":[]}'),
          result(1, 'a'),
          tool(2, 'b', 'run_subagents', '{"subagents":[{"label":"um"'),
        ],
      },
      { chat: one, events: [user(3, 'Faça um')] },
    ];
    const { result: timeline } = renderHook(() => useTimeline(parts));
    expect(timeline.current.map(line)).toStrictEqual([
      'turn pessoa tool,result',
      'message pessoa parte-1 Faça um',
    ]);
  });
});
