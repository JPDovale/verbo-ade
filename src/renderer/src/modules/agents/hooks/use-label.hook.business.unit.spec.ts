import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useLabel } from './use-label.hook';

describe('useLabel', () => {
  test('[USELAB-BUS-U01] a tab is named by its own name when known, and by what it shows when not', () => {
    const { result } = renderHook(() => useLabel());
    const label = result.current;
    expect(label({ kind: 'agent', slug: 'vega' }, { agent: 'Revisora' })).toStrictEqual({
      label: 'Revisora',
      icon: 'agents',
    });
    expect(label({ kind: 'room', slug: 'revisao' }, {})).toStrictEqual({
      label: 'revisao',
      icon: 'rooms',
    });
    expect(label({ kind: 'chat', slug: 'x' }, { chat: 'Login' }).label).toBe('Login');
    expect(label({ kind: 'chat', slug: 'x' }, {}).label).toBe('Chat');
    expect(label({ kind: 'new-chat' }, {}).label).toBe('New chat');
    expect(label({ kind: 'new-agent' }, {}).label).toBe('New agent');
    expect(label({ kind: 'tests', slug: '/loja' }, {})).toStrictEqual({
      label: 'Tests',
      icon: 'lab',
    });
    expect(label({ kind: 'gallery' }, {}).label).toBe('Agents and rooms');
    expect(label({ kind: 'welcome' }, {})).toStrictEqual({ label: 'Verbo ADE', icon: 'star' });
  });
});
