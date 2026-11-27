import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useWording } from './use-wording.hook';

describe('useWording (projects)', () => {
  test('[PJWRDK-BUS-U01] speaks English by default', () => {
    document.documentElement.lang = 'en';
    const { result } = renderHook(() => useWording());
    expect(result.current.personal).toBe('Personal');
    expect(result.current.closeProject('Loja')).toBe('Close Loja');
    expect(result.current.noAccountFor('codex')).toBe(
      'No Codex account is connected here: pick another provider below or connect one.',
    );
    expect(result.current.whoYouAre('ana')).toBe(
      'Saved in .verbo/people/ana.yaml, versioned with the project.',
    );
  });

  test('[PJWRDK-BUS-U02] speaks Portuguese when the interface does', () => {
    document.documentElement.lang = 'pt';
    const { result } = renderHook(() => useWording());
    expect(result.current.personal).toBe('Pessoal');
    expect(result.current.howYouRun).toBe('Como você roda');
    expect(result.current.noAccountFor('claude-code')).toBe(
      'Nenhuma conta do Claude Code conectada aqui: escolha outro provedor abaixo ou conecte uma.',
    );
    document.documentElement.lang = 'en';
  });
});
