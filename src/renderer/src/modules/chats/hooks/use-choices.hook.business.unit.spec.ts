import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useDraft } from '../../agents/hooks/use-draft.hook';
import { useChoices } from './use-choices.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    if (channel === 'connections:harnesses')
      return Promise.resolve(ok({ harnesses: ScriptedMock.harnesses }));
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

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

/** O rascunho e as escolhas juntos, como o painel os usa, com as contas dadas (ou ainda chegando). */
function useBoth(accounts: readonly Connection[] | undefined, fresh = true) {
  const editor = useDraft(
    [],
    undefined,
    (accounts ?? []).map((connection) => connection.provider),
  );
  return { editor, choices: useChoices(editor, accounts, fresh) };
}

/** Uma escolha de algum harness pela chave dela no runtime. */
function settingOf(editor: ReturnType<typeof useDraft>, key: string) {
  const setting = editor.known
    .flatMap((harness) => harness.settings)
    .find((one) => one.key === key);
  if (!setting) throw new Error(`nenhum harness declara ${key}`);
  return setting;
}

/** O valor escolhido de uma escolha de algum harness. */
function chosen(editor: ReturnType<typeof useDraft>, key: string): string {
  return editor.permissions.valueOf(settingOf(editor, key));
}

/** As gravações das escolhas, na ordem. */
function remembered(calls: readonly Call[]): unknown[] {
  return calls.filter((call) => call.channel === 'settings:remember').map((call) => call.input);
}

describe('useChoices', () => {
  test('[CHCHOH-BUS-U01] waits for the accounts, then brings the saved choices back without saving them again', async () => {
    const calls = mainAnswering({
      'settings:composer': ok({
        model: 'gpt-6.1-terra',
        effort: 'minimal',
        sandbox: 'read-only',
        account: 'codex-extra',
      }),
    });
    const { result, rerender } = renderHook<
      ReturnType<typeof useBoth>,
      { accounts: readonly Connection[] | undefined }
    >(({ accounts }) => useBoth(accounts), { initialProps: { accounts: undefined } });
    expect(calls).toStrictEqual([]);
    rerender({ accounts: [personal, work, side] });
    await waitFor(() => expect(result.current.editor.draft.model).toBe('gpt-6.1-terra'));
    expect(result.current.editor.runtime).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.1-terra',
      reasoningEffort: 'minimal',
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      networkAccess: false,
      webSearch: 'disabled',
    });
    expect(result.current.choices.account).toBe('codex-extra');
    expect(result.current.choices.usable).toStrictEqual([work, side]);
    expect(calls).toStrictEqual([{ channel: 'settings:composer', input: {} }]);
  });

  test('[CHCHOH-BUS-U02] with nothing saved, the first model of a connected provider and its first account; each change is saved whole', async () => {
    const calls = mainAnswering({
      'settings:composer': ok({}),
      'settings:remember': ok({}),
    });
    const { result } = renderHook(() => useBoth([work]));
    await waitFor(() => expect(calls).toHaveLength(1));
    await waitFor(() => expect(result.current.editor.draft.model).toBe('gpt-6.2-sol'));
    expect(result.current.editor.draft.model).toBe('gpt-6.2-sol');
    expect(result.current.choices.account).toBe('codex-trabalho');
    act(() => result.current.editor.chooseEffort('low'));
    await waitFor(() =>
      expect(remembered(calls)).toStrictEqual([
        {
          composer: {
            model: 'gpt-6.2-sol',
            effort: 'low',
            account: 'codex-trabalho',
            permissionMode: 'default',
            approvalPolicy: 'on-request',
            sandbox: 'workspace-write',
          },
        },
      ]),
    );
  });

  test('[CHCHOH-BUS-U03] a saved account that no longer exists falls back to the first one (and that is saved); choosing another saves it', async () => {
    const calls = mainAnswering({
      'settings:composer': ok({ model: 'gpt-6-luna', effort: 'minimal', account: 'codex-velha' }),
      'settings:remember': ok({}),
    });
    const { result } = renderHook(() => useBoth([personal, work, side]));
    await waitFor(() => expect(result.current.editor.draft.model).toBe('gpt-6-luna'));
    expect(result.current.choices.account).toBe('codex-trabalho');
    act(() => result.current.choices.chooseAccount('codex-extra'));
    const composer = {
      model: 'gpt-6-luna',
      effort: 'minimal',
      permissionMode: 'default',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
    };
    await waitFor(() =>
      expect(remembered(calls)).toStrictEqual([
        { composer: { ...composer, account: 'codex-trabalho' } },
        { composer: { ...composer, account: 'codex-extra' } },
      ]),
    );
  });

  test('[CHCHOH-BUS-U05] a saved model whose provider is no longer connected stays on the default model and effort', async () => {
    const calls = mainAnswering({
      'settings:composer': ok({ model: 'gpt-6-luna', effort: 'minimal', permissionMode: 'plan' }),
      'settings:remember': ok({}),
    });
    const { result } = renderHook(() => useBoth([personal]));
    await waitFor(() => expect(chosen(result.current.editor, 'permissionMode')).toBe('plan'));
    expect(result.current.editor.runtime).toStrictEqual({
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'plan',
      allowedTools: [],
      disallowedTools: [],
    });
    expect(calls.at(0)).toStrictEqual({ channel: 'settings:composer', input: {} });
  });

  test('[CHCHOH-BUS-U04] when the saved choices cannot be read, starts on the defaults and still saves the changes', async () => {
    const calls = mainAnswering({
      'settings:composer': fail({ code: 'invalid-settings', message: 'config/composer.yaml: …' }),
      'settings:remember': ok({}),
    });
    const { result } = renderHook(() => useBoth([personal]));
    await waitFor(() => expect(calls).toStrictEqual([{ channel: 'settings:composer', input: {} }]));
    act(() =>
      result.current.editor.permissions.choose(
        settingOf(result.current.editor, 'permissionMode'),
        'acceptEdits',
      ),
    );
    await waitFor(() =>
      expect(remembered(calls)).toStrictEqual([
        {
          composer: {
            model: 'claude-opus-5-5',
            effort: 'high',
            account: 'claude-code-pessoal',
            permissionMode: 'acceptEdits',
            approvalPolicy: 'on-request',
            sandbox: 'workspace-write',
          },
        },
      ]),
    );
  });

  test('[CHCHOH-BUS-U06] each time a new chat shows up in the window, the last saved choices (made in any window) come back, without saving them again', async () => {
    const answers: Record<string, unknown> = {
      'settings:composer': ok({ model: 'claude-opus-5-5', permissionMode: 'auto' }),
      'settings:remember': ok({}),
    };
    const calls = mainAnswering(answers);
    const { result, rerender } = renderHook<ReturnType<typeof useBoth>, { fresh: boolean }>(
      ({ fresh }) => useBoth([personal], fresh),
      { initialProps: { fresh: true } },
    );
    await waitFor(() => expect(chosen(result.current.editor, 'permissionMode')).toBe('auto'));
    rerender({ fresh: false });
    answers['settings:composer'] = ok({ model: 'claude-opus-5-5', permissionMode: 'default' });
    rerender({ fresh: true });
    await waitFor(() => expect(chosen(result.current.editor, 'permissionMode')).toBe('default'));
    expect(calls.filter((call) => call.channel === 'settings:composer')).toHaveLength(2);
    expect(remembered(calls)).toStrictEqual([]);
  });
});
