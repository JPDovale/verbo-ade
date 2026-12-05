import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useDraft } from '../../agents/hooks/use-draft.hook';
import { SetupComponent } from './setup.component';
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
const home: Connection = {
  id: 'claude-code-casa',
  provider: 'claude-code',
  label: 'Casa',
  auth: 'api-key',
};
const work: Connection = {
  id: 'codex-trabalho',
  provider: 'codex',
  label: 'Trabalho',
  auth: 'api-key',
};

/**
 * Os seletores com um rascunho de verdade, nos provedores das contas dadas; `seen` recebe o runtime
 * a cada render, e `chosen` cada conta escolhida.
 */
function Harness({
  connections,
  usable,
  account,
  seen = [],
  chosen = [],
}: {
  readonly connections: readonly Connection[];
  readonly usable: readonly Connection[];
  readonly account: string | undefined;
  readonly seen?: unknown[];
  readonly chosen?: string[];
}) {
  const editor = useDraft(
    [],
    undefined,
    connections.map((connection) => connection.provider),
  );
  seen.push(editor.runtime);
  return (
    <SetupComponent
      choices={{ all: connections, usable, account, chooseAccount: (id) => chosen.push(id) }}
      editor={editor}
    />
  );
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

describe('SetupComponent', () => {
  test('[CHSETC-BUS-U01] shows the model, the effort and the permission mode as chips that open above; one account, no account chip', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <Harness account="claude-code-pessoal" connections={[personal]} usable={[personal]} />,
    );
    await settled();
    const view = within(container);
    const model = view.getByRole('button', { name: 'Model' });
    expect(model.textContent).toBe('Opus 5.5');
    expect(model.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Claude Code');
    expect(view.getByRole('button', { name: 'Effort' }).textContent).toBe('High');
    expect(view.getByRole('button', { name: 'Permission mode' }).textContent).toBe('Ask');
    expect(view.getByRole('button', { name: 'Effort' }).className).toBe(
      'flex items-center text-left transition-colors h-7 max-w-48 gap-1 rounded-md px-1.5 hover:bg-line',
    );
    expect(view.queryByRole('button', { name: 'Account' })).toBe(null);
  });

  test('[CHSETC-BUS-U02] a Codex model swaps the permission mode for its approvals and sandbox', async () => {
    const seen: unknown[] = [];
    const { container } = render(
      <Harness
        account="claude-code-pessoal"
        connections={[personal, work]}
        seen={seen}
        usable={[personal]}
      />,
    );
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    fireEvent.click(view.getByRole('button', { name: 'Codex · Trabalho' }));
    fireEvent.click(view.getByRole('button', { name: 'GPT-6.2 Sol' }));
    expect(view.queryByRole('button', { name: 'Permission mode' })).toBe(null);
    expect(view.getByRole('button', { name: 'Approvals' }).textContent).toBe('When it asks');
    expect(view.getByRole('button', { name: 'Sandbox' }).textContent).toBe('Write in the folder');
    fireEvent.click(view.getByRole('button', { name: 'Sandbox' }));
    fireEvent.click(view.getByRole('button', { name: 'Read only' }));
    expect(seen.at(-1)).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      networkAccess: false,
      webSearch: 'disabled',
    });
  });

  test('[CHSETC-BUS-U03] choosing the effort and the permission mode changes how the chat runs', async () => {
    const seen: unknown[] = [];
    const { container } = render(
      <Harness account={undefined} connections={[personal]} seen={seen} usable={[personal]} />,
    );
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Effort' }));
    fireEvent.click(view.getByRole('button', { name: 'Max' }));
    fireEvent.click(view.getByRole('button', { name: 'Permission mode' }));
    fireEvent.click(view.getByRole('button', { name: 'Plan only' }));
    expect(view.getByRole('button', { name: 'Effort' }).textContent).toBe('Max');
    expect(seen.at(-1)).toStrictEqual({
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'max',
      permissionMode: 'plan',
      allowedTools: [],
      disallowedTools: [],
    });
  });

  test('[CHSETC-BUS-U04] each account is an entry of the model picker, numbered within its provider; a model there picks the account too', async () => {
    document.documentElement.lang = 'en';
    const chosen: string[] = [];
    const { container } = render(
      <Harness
        account="claude-code-pessoal"
        chosen={chosen}
        connections={[personal, home, work]}
        usable={[personal, home]}
      />,
    );
    await settled();
    const view = within(container);
    const model = view.getByRole('button', { name: 'Model' });
    expect(model.textContent).toBe('1Opus 5.5');
    expect(view.queryByRole('button', { name: 'Account' })).toBe(null);
    fireEvent.click(model);
    expect(
      ['Claude Code · Pessoal', 'Claude Code · Casa', 'Codex · Trabalho'].map(
        (name) => view.getByRole('button', { name }).textContent,
      ),
    ).toStrictEqual(['1', '2', '']);
    fireEvent.click(view.getByRole('button', { name: 'Claude Code · Casa' }));
    expect(view.getByText('Claude Code · Casa', { selector: 'span' }).className).toBe(
      'truncate px-1.5 pt-1 pb-0.5 text-xs text-faint',
    );
    fireEvent.click(view.getByRole('button', { name: 'Sonnet 5.5' }));
    expect(chosen).toStrictEqual(['claude-code-casa']);
  });
});
