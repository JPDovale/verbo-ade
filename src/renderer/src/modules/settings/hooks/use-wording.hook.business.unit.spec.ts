import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording (settings)', () => {
  test('[STWRDH-BUS-U01] speaks English by default, counting the tools of a server', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.mcpsOf('Casa')).toBe('MCP · Casa');
    expect(result.current.toolCount(1)).toBe('1 tool');
    expect(result.current.toolCount(3)).toBe('3 tools');
    expect(result.current.addHttp).toBe('Add via HTTP');
  });

  test('[STWRDH-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.mcps).toBe('Servidores MCP');
    expect(result.current.toolCount(1)).toBe('1 ferramenta');
    expect(result.current.toolCount(2)).toBe('2 ferramentas');
    expect(result.current.statuses['needs-auth']).toBe('Precisa de login');
    expect(result.current.emptyTitle).toBe('Nenhum MCP conectado ainda');
    document.documentElement.lang = 'en';
  });
});
