import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording (agents)', () => {
  test('[AGWRDH-BUS-U01] speaks English by default, counting the tools an agent gets', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.mcp).toBe('MCP servers');
    expect(result.current.allTools).toBe('All tools');
    expect(result.current.someTools(1)).toBe('1 tool');
    expect(result.current.someTools(4)).toBe('4 tools');
  });

  test('[AGWRDH-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.allTools).toBe('Todas as ferramentas');
    expect(result.current.someTools(2)).toBe('2 ferramentas');
    expect(result.current.loadingTools).toBe('Listando as ferramentas…');
    document.documentElement.lang = 'en';
  });
});
