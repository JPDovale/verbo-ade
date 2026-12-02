import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Chat } from '../../../../../shared/schemas/chat.schema';
import { useFamily } from './use-family.hook';

/** Um chat com o provedor, sem agente, aberto no minuto dado. */
function free(id: string, minute: number): Chat {
  return {
    id,
    title: id,
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
    createdAt: `2026-11-26T10:0${String(minute)}:00.000Z`,
  };
}

/** O chat de um agente, com quem lhe delegou a tarefa. */
function chat(id: string, minute: number, parent: string): Chat {
  return { ...free(id, minute), subject: { kind: 'agent', slug: id }, parent };
}

describe('useFamily', () => {
  test('[USEFAM-BUS-U01] an agent gathers what it delegated, at any depth, oldest first; the chat with the provider gathers nobody, so the agent it calls stands alone', () => {
    const chats = [
      chat('neto', 3, 'filho'),
      chat('sobrinho', 5, 'lider'),
      chat('orfao', 4, 'apagado'),
      chat('filho', 2, 'lider'),
      chat('lider', 1, 'pessoa'),
      free('pessoa', 0),
    ];
    const { result } = renderHook(() => useFamily(chats));
    expect(result.current.roots.map((one) => one.id)).toStrictEqual(['orfao', 'lider', 'pessoa']);
    expect(result.current.membersOf('lider').map((one) => one.id)).toStrictEqual([
      'filho',
      'neto',
      'sobrinho',
    ]);
    expect(result.current.membersOf('pessoa')).toStrictEqual([]);
    expect(result.current.membersOf('orfao')).toStrictEqual([]);
  });

  test('[USEFAM-BUS-U02] chats that point at each other are each listed once', () => {
    const chats = [chat('um', 0, 'dois'), chat('dois', 1, 'um')];
    const { result } = renderHook(() => useFamily(chats));
    expect(result.current.membersOf('um').map((one) => one.id)).toStrictEqual(['dois']);
  });

  test('[USEFAM-BUS-U03] subagents gather under whoever called them, even the chat with the provider; one whose caller is gone stands alone', () => {
    const helper = (id: string, minute: number, caller: string): Chat => ({
      ...free(id, minute),
      subagent: { caller, label: id },
    });
    const chats = [
      free('pessoa', 0),
      helper('parte-2', 2, 'pessoa'),
      helper('parte-1', 1, 'pessoa'),
      helper('perdido', 3, 'apagado'),
      chat('lider', 4, 'pessoa'),
      helper('do-lider', 5, 'lider'),
    ];
    const { result } = renderHook(() => useFamily(chats));
    expect(result.current.roots.map((one) => one.id)).toStrictEqual(['pessoa', 'perdido', 'lider']);
    expect(result.current.membersOf('pessoa').map((one) => one.id)).toStrictEqual([
      'parte-1',
      'parte-2',
    ]);
    expect(result.current.membersOf('lider').map((one) => one.id)).toStrictEqual(['do-lider']);
  });
});
