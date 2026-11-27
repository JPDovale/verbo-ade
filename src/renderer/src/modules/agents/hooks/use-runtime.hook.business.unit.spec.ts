import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { useRuntime } from './use-runtime.hook';

const claude = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};

describe('useRuntime', () => {
  test('[USERUN-BUS-U01] starts on Opus 5.5 with high effort and the cautious permissions', () => {
    const { result } = renderHook(() => useRuntime());
    expect(result.current.draft).toStrictEqual({ model: 'claude-opus-5-5', effort: 'high' });
    expect(result.current.provider).toBe('claude-code');
    expect(result.current.efforts).toStrictEqual(['low', 'medium', 'high', 'xhigh', 'max']);
    expect(result.current.runtime).toStrictEqual(claude);
  });

  test('[USERUN-BUS-U02] a Codex model runs on Codex, with its effort and its permissions', () => {
    const { result } = renderHook(() => useRuntime());
    act(() => result.current.chooseModel('gpt-6.2-astra'));
    act(() => result.current.chooseEffort('minimal'));
    act(() => result.current.permissions.choose('sandbox', 'read-only'));
    act(() => result.current.permissions.choose('network', 'on'));
    expect(result.current.provider).toBe('codex');
    expect(result.current.runtime).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.2-astra',
      reasoningEffort: 'minimal',
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      networkAccess: true,
      webSearch: 'disabled',
    });
  });

  test('[USERUN-BUS-U03] the Claude Code permissions carry the mode and the tool rules', () => {
    const { result } = renderHook(() => useRuntime());
    act(() => result.current.permissions.choose('permissionMode', 'acceptEdits'));
    act(() => result.current.permissions.chooseRule('Bash', 'deny'));
    act(() => result.current.permissions.chooseRule('Read', 'allow'));
    act(() => result.current.chooseEffort('max'));
    expect(result.current.runtime).toStrictEqual({
      ...claude,
      effort: 'max',
      permissionMode: 'acceptEdits',
      allowedTools: ['Read'],
      disallowedTools: ['Bash'],
    });
  });

  test('[USERUN-BUS-U04] an effort the model does not accept is ignored, or falls back to medium on a switch', () => {
    const { result } = renderHook(() => useRuntime());
    act(() => result.current.chooseEffort('minimal'));
    expect(result.current.draft.effort).toBe('high');
    act(() => result.current.chooseModel('gpt-6-luna'));
    act(() => result.current.chooseEffort('minimal'));
    act(() => result.current.chooseModel('claude-sonnet-5-5'));
    expect(result.current.draft).toStrictEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
  });

  test('[USERUN-BUS-U05] reset goes back to the defaults, permissions included', () => {
    const { result } = renderHook(() => useRuntime());
    act(() => result.current.chooseModel('gpt-6.2-sol'));
    act(() => result.current.permissions.choose('approvalPolicy', 'never'));
    act(() => result.current.reset());
    expect(result.current.runtime).toStrictEqual(claude);
  });
});
