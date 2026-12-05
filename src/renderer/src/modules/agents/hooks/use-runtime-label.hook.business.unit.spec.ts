import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { useRuntimeLabel } from './use-runtime-label.hook';

const codex = {
  provider: 'codex',
  model: 'gpt-6-luna',
  reasoningEffort: 'minimal',
  approvalPolicy: 'never',
  sandbox: 'read-only',
};

describe('useRuntimeLabel', () => {
  test('[AGRUNL-BUS-U01] names the harness, the model and the effort by what each adapter declares', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () =>
      Promise.resolve(ok({ harnesses: ScriptedMock.harnesses })),
    );
    const { result } = renderHook(() => useRuntimeLabel());
    expect([result.current.nameOf('codex'), result.current.summaryOf(codex)]).toStrictEqual([
      'codex',
      'gpt-6-luna',
    ]);
    await waitFor(() => expect(result.current.harnesses).toHaveLength(2));
    expect(result.current.nameOf('codex')).toBe('Codex');
    expect(result.current.nameOf('gemini')).toBe('gemini');
    expect(result.current.modelOf('gpt-6-luna')).toBe('GPT-6 Luna');
    expect(result.current.modelOf('gpt-7-futuro')).toBe('gpt-7-futuro');
    expect(result.current.summaryOf(codex)).toBe('gpt-6-luna · Minimal');
    expect(result.current.summaryOf({ provider: 'gemini', model: 'g-1' })).toBe('g-1');
  });
});
