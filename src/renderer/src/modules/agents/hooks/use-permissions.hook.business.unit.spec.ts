import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { usePermissions } from './use-permissions.hook';

/** Os dois harnesses como os adapters se declaram: um com regras por ferramenta, outro sem. */
const { claude: CLAUDE, codex: CODEX } = ScriptedMock;

describe('usePermissions', () => {
  test('[AGPRMK-BUS-U01] starts at the default of each choice the harness declares', () => {
    const { result } = renderHook(() => usePermissions());
    expect(result.current.grantedBy(CLAUDE)).toStrictEqual({
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    });
    expect(result.current.grantedBy(CODEX)).toStrictEqual({
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      networkAccess: false,
      webSearch: 'disabled',
    });
  });

  test('[AGPRMK-BUS-U02] reads each choice by its setting, and the rules it offers for each tool', () => {
    const { result } = renderHook(() => usePermissions());
    expect(result.current.valueOf(ScriptedMock.setting('sandbox'))).toBe('workspace-write');
    expect(result.current.valueOf(ScriptedMock.setting('networkAccess'))).toBe('off');
    expect(result.current.rules).toStrictEqual(['ask', 'allow', 'deny']);
    expect(result.current.ruleOf('Read')).toBe('ask');
  });

  test('[AGPRMK-BUS-U03] a choice takes only one of its options, and a switch is stored as a boolean', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.choose(ScriptedMock.setting('permissionMode'), 'plan'));
    act(() => result.current.choose(ScriptedMock.setting('sandbox'), 'read-only'));
    act(() => result.current.choose(ScriptedMock.setting('networkAccess'), 'on'));
    act(() => result.current.choose(ScriptedMock.setting('webSearch'), 'live'));
    act(() => result.current.choose(ScriptedMock.setting('approvalPolicy'), 'always'));
    expect(result.current.grantedBy(CLAUDE).permissionMode).toBe('plan');
    expect(result.current.grantedBy(CODEX)).toStrictEqual({
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      networkAccess: true,
      webSearch: 'live',
    });
  });

  test('[AGPRMK-BUS-U04] each tool follows the mode, or is allowed, or is blocked, in the keys of the harness', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.chooseRule('Read', 'allow'));
    act(() => result.current.chooseRule('Grep', 'allow'));
    act(() => result.current.chooseRule('Bash', 'deny'));
    act(() => result.current.chooseRule('Edit', 'maybe'));
    expect(result.current.ruleOf('Bash')).toBe('deny');
    expect(result.current.ruleOf('Edit')).toBe('ask');
    expect(result.current.grantedBy(CLAUDE)).toStrictEqual({
      permissionMode: 'default',
      allowedTools: ['Read', 'Grep'],
      disallowedTools: ['Bash'],
    });
    // O harness sem regras por ferramenta não leva as regras.
    expect(result.current.grantedBy(CODEX)).toStrictEqual({
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      networkAccess: false,
      webSearch: 'disabled',
    });
    act(() => result.current.chooseRule('Read', 'ask'));
    expect(result.current.grantedBy(CLAUDE).allowedTools).toStrictEqual(['Grep']);
  });

  test('[AGPRMK-BUS-U05] reset brings everything back to the default', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.choose(ScriptedMock.setting('permissionMode'), 'auto'));
    act(() => result.current.chooseRule('Bash', 'deny'));
    act(() => result.current.reset());
    expect(result.current.grantedBy(CLAUDE)).toStrictEqual({
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    });
  });

  test('[AGPRMK-BUS-U06] a tool outside the list of the harness keeps its rule, after the ones of the harness', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.chooseRule('mcp__loja__list_tasks', 'allow'));
    act(() => result.current.chooseRule('Read', 'allow'));
    act(() => result.current.chooseRule('mcp__loja__delete_task', 'deny'));
    expect(result.current.grantedBy(CLAUDE)).toStrictEqual({
      permissionMode: 'default',
      allowedTools: ['Read', 'mcp__loja__list_tasks'],
      disallowedTools: ['mcp__loja__delete_task'],
    });
  });

  test('[AGPRMK-BUS-U07] editing an agent, starts at what its runtime has (an MCP tool too) and reset goes back to it', () => {
    const runtime = {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      permissionMode: 'acceptEdits',
      allowedTools: ['Read', 'mcp__github__list'],
      disallowedTools: ['Bash'],
    };
    const { result } = renderHook(() => usePermissions(runtime, [CLAUDE, CODEX]));
    expect(result.current.pristine).toBe(true);
    expect(result.current.grantedBy(CLAUDE)).toStrictEqual({
      permissionMode: 'acceptEdits',
      allowedTools: ['Read', 'mcp__github__list'],
      disallowedTools: ['Bash'],
    });
    act(() => result.current.chooseRule('Bash', 'allow'));
    expect(result.current.pristine).toBe(false);
    expect(result.current.grantedBy(CLAUDE).allowedTools).toStrictEqual([
      'Read',
      'Bash',
      'mcp__github__list',
    ]);
    act(() => result.current.reset());
    expect(result.current.pristine).toBe(true);
    expect(result.current.ruleOf('Bash')).toBe('deny');
  });
});
