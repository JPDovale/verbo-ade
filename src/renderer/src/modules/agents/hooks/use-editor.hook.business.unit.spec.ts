import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useEditor } from './use-editor.hook';

const VEGA: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { icon: 'eye', color: 'cyan' },
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '# Revisora',
  evals: [{ name: 'Lint', script: 'evals/lint.sh' }],
};

/** O servidor responde os harnesses e os scripts dos evals do agente. */
beforeEach(() => {
  const scripts = ok({ scripts: { 'lint.sh': 'pnpm lint\n' } });
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel) => Promise.resolve({ 'agents:scripts': scripts }[channel])),
  );
});

/** O editor do agente, gravando no `saved` e devolvendo o agente gravado na próxima volta. */
async function editing() {
  const saved: { agent: Agent; scripts: Record<string, string> }[] = [];
  const hook = renderHook(
    ({ agent }) =>
      useEditor(agent, '/repos/loja', (next, scripts) => {
        saved.push({ agent: next, scripts });
        return Promise.resolve(null);
      }),
    { initialProps: { agent: VEGA } },
  );
  await waitFor(() => expect(hook.result.current.evals.loading).toBe(false));
  return { ...hook, saved };
}

describe('useEditor', () => {
  test('[USEEDT-BUS-U01] starts with nothing to save; a change makes it dirty and discard brings it back', async () => {
    const { result } = await editing();
    expect(result.current.dirty).toBe(false);
    act(() => result.current.draft.change({ prompt: '# Revisora\n\nRevise diffs.' }));
    expect(result.current.dirty).toBe(true);
    act(() => result.current.draft.change({ prompt: '# Revisora' }));
    expect(result.current.dirty).toBe(false);
    act(() => result.current.draft.change({ name: 'Outra' }));
    act(() => result.current.evals.setAttempts(5));
    expect(result.current.dirty).toBe(true);
    act(() => result.current.discard());
    expect(result.current.dirty).toBe(false);
    expect(result.current.draft.draft.name).toBe('Revisora');
    expect(result.current.evals.draft.attempts).toBe(3);
  });

  test('[USEEDT-BUS-U02] save writes everything at once: the edited agent with its evals and the scripts in use', async () => {
    const { result, rerender, saved } = await editing();
    act(() => result.current.draft.change({ description: 'Revisa diffs.', icon: 'bug' }));
    act(() => result.current.evals.setAttempts(2));
    await act(() => result.current.save());
    expect(saved).toStrictEqual([
      {
        agent: {
          ...VEGA,
          description: 'Revisa diffs.',
          avatar: { icon: 'bug', color: 'cyan' },
          attempts: 2,
        },
        scripts: { 'lint.sh': 'pnpm lint\n' },
      },
    ]);
    rerender({ agent: saved[0]?.agent ?? VEGA });
    await waitFor(() => expect(result.current.evals.loading).toBe(false));
    expect(result.current.dirty).toBe(false);
    expect(result.current.draft.draft.description).toBe('Revisa diffs.');
  });

  test('[USEEDT-BUS-U03] the agent changed elsewhere: with nothing changed here it starts over from it; with changes, they stay', async () => {
    const { result, rerender } = await editing();
    rerender({ agent: { ...VEGA, name: 'Mudou no git' } });
    expect(result.current.draft.draft.name).toBe('Mudou no git');
    act(() => result.current.draft.change({ prompt: 'meu texto' }));
    rerender({ agent: { ...VEGA, name: 'De novo' } });
    expect(result.current.draft.draft.prompt).toBe('meu texto');
    expect(result.current.dirty).toBe(true);
  });
});
