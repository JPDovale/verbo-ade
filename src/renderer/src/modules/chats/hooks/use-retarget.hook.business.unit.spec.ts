import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useDraft } from '../../agents/hooks/use-draft.hook';
import { useRetarget, type Opened } from './use-retarget.hook';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

const personal: Connection = {
  id: 'claude-code-pessoal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
};
const work: Connection = {
  id: 'codex-trabalho',
  provider: 'codex',
  label: 'Trabalho',
  auth: 'api-key',
};
const side: Connection = { id: 'codex-extra', provider: 'codex', label: 'Extra', auth: 'api-key' };

const codexChat: Opened = {
  id: 'a',
  runtime: {
    provider: 'codex',
    model: 'gpt-6-luna',
    reasoningEffort: 'minimal',
    approvalPolicy: 'never',
    sandbox: 'read-only',
  },
  connection: 'codex-extra',
};

/** O rascunho e o retarget juntos, como a sessão os usa. */
function useBoth(opened: Opened | undefined) {
  const accounts = [personal, work, side];
  const editor = useDraft(
    [],
    undefined,
    accounts.map((connection) => connection.provider),
  );
  return { editor, choices: useRetarget(editor, accounts, opened) };
}

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(
      channel === 'connections:harnesses' ? ok({ harnesses: ScriptedMock.harnesses }) : undefined,
    ),
  );
});

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 0);
      }),
  );
}

describe('useRetarget', () => {
  test('[CHRETH-BUS-U01] starts as the opened chat runs, in its account', async () => {
    const { result } = renderHook(() => useBoth(codexChat));
    await settled();
    expect(result.current.editor.runtime).toStrictEqual({
      ...codexChat.runtime,
      networkAccess: false,
      webSearch: 'disabled',
    });
    expect(result.current.choices.account).toBe('codex-extra');
    expect(result.current.choices.usable).toStrictEqual([work, side]);
  });

  test('[CHRETH-BUS-U02] a change sticks until another chat is opened; a chat without account takes the first of the provider', async () => {
    const { result, rerender } = renderHook(({ opened }) => useBoth(opened), {
      initialProps: { opened: codexChat },
    });
    await settled();
    act(() => result.current.editor.chooseModel('claude-sonnet-5-5'));
    expect(result.current.editor.runtime?.model).toBe('claude-sonnet-5-5');
    expect(result.current.choices.account).toBe('claude-code-pessoal');
    rerender({ opened: { ...codexChat } });
    expect(result.current.editor.runtime?.model).toBe('claude-sonnet-5-5');
    rerender({ opened: { ...codexChat, id: 'b', connection: null } });
    expect(result.current.editor.runtime?.model).toBe('gpt-6-luna');
    expect(result.current.choices.account).toBe('codex-trabalho');
  });
});
