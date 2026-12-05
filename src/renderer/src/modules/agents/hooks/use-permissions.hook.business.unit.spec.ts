import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { HarnessDescriptor } from '../../../../../shared/schemas/harness.schema';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { usePermissions } from './use-permissions.hook';

/** Os dois harnesses como os adapters se declaram: um com regras por ferramenta, outro sem. */
const [CLAUDE, CODEX] = ScriptedMock.harnesses as [HarnessDescriptor, HarnessDescriptor];

/** Uma escolha do harness pela chave dela no runtime. */
function settingOf(harness: HarnessDescriptor, key: string): HarnessDescriptor['settings'][number] {
  const setting = harness.settings.find((one) => one.key === key);
  if (!setting) throw new Error(`${harness.id} não declara ${key}`);
  return setting;
}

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
    expect(result.current.valueOf(settingOf(CODEX, 'sandbox'))).toBe('workspace-write');
    expect(result.current.valueOf(settingOf(CODEX, 'networkAccess'))).toBe('off');
    expect(result.current.rules).toStrictEqual(['ask', 'allow', 'deny']);
    expect(result.current.ruleOf('Read')).toBe('ask');
  });

  test('[AGPRMK-BUS-U03] a choice takes only one of its options, and a switch is stored as a boolean', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.choose(settingOf(CLAUDE, 'permissionMode'), 'plan'));
    act(() => result.current.choose(settingOf(CODEX, 'sandbox'), 'read-only'));
    act(() => result.current.choose(settingOf(CODEX, 'networkAccess'), 'on'));
    act(() => result.current.choose(settingOf(CODEX, 'webSearch'), 'live'));
    act(() => result.current.choose(settingOf(CODEX, 'approvalPolicy'), 'always'));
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
    expect(result.current.grantedBy(CODEX)).not.toHaveProperty('allowedTools');
    act(() => result.current.chooseRule('Read', 'ask'));
    expect(result.current.grantedBy(CLAUDE).allowedTools).toStrictEqual(['Grep']);
  });

  test('[AGPRMK-BUS-U05] reset brings everything back to the default', () => {
    const { result } = renderHook(() => usePermissions());
    act(() => result.current.choose(settingOf(CLAUDE, 'permissionMode'), 'auto'));
    act(() => result.current.chooseRule('Bash', 'deny'));
    act(() => result.current.reset());
    expect(result.current.grantedBy(CLAUDE)).toStrictEqual({
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    });
  });
});
