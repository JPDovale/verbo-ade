import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { usePermissions } from './use-permissions.hook';

describe('usePermissions', () => {
  test('[AGPRMK-BUS-U01] starts at the most careful default of each provider', () => {
    const { result } = renderHook(() => usePermissions());
    expect(result.current.claude).toStrictEqual({
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    });
    expect(result.current.codex).toStrictEqual({
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      networkAccess: false,
      webSearch: 'disabled',
    });
  });

  test('[AGPRMK-BUS-U02] offers the options exactly as each provider takes them', () => {
    const { result } = renderHook(() => usePermissions());
    expect(result.current.options).toStrictEqual({
      permissionMode: ['default', 'acceptEdits', 'plan', 'dontAsk', 'auto', 'bypassPermissions'],
      approvalPolicy: ['untrusted', 'on-failure', 'on-request', 'never'],
      sandbox: ['read-only', 'workspace-write', 'danger-full-access'],
      network: ['off', 'on'],
      webSearch: ['disabled', 'cached', 'live'],
    });
    expect(result.current.tools).toStrictEqual([
      'Read',
      'Glob',
      'Grep',
      'Edit',
      'Write',
      'NotebookEdit',
      'Bash',
      'WebFetch',
      'WebSearch',
      'Agent',
      'TodoWrite',
    ]);
  });

  test('[AGPRMK-BUS-U03] a choice takes only one of its options', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.choose('permissionMode', 'plan'));
    act(() => result.current.choose('sandbox', 'read-only'));
    act(() => result.current.choose('network', 'on'));
    act(() => result.current.choose('webSearch', 'live'));
    act(() => result.current.choose('approvalPolicy', 'always'));
    expect(result.current.claude.permissionMode).toBe('plan');
    expect(result.current.codex).toStrictEqual({
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      networkAccess: true,
      webSearch: 'live',
    });
  });

  test('[AGPRMK-BUS-U04] each tool follows the mode, or is allowed, or is blocked', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.chooseRule('Read', 'allow'));
    act(() => result.current.chooseRule('Grep', 'allow'));
    act(() => result.current.chooseRule('Bash', 'deny'));
    act(() => result.current.chooseRule('Edit', 'maybe'));
    expect(result.current.ruleOf('Bash')).toBe('deny');
    expect(result.current.ruleOf('Edit')).toBe('ask');
    expect(result.current.claude).toStrictEqual({
      permissionMode: 'default',
      allowedTools: ['Read', 'Grep'],
      disallowedTools: ['Bash'],
    });
    act(() => result.current.chooseRule('Read', 'ask'));
    expect(result.current.claude.allowedTools).toStrictEqual(['Grep']);
  });

  test('[AGPRMK-BUS-U05] reset brings everything back to the default', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.choose('permissionMode', 'auto'));
    act(() => result.current.chooseRule('Bash', 'deny'));
    act(() => result.current.reset());
    expect(result.current.claude).toStrictEqual({
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    });
  });
});
