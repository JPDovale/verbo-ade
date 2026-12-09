import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { AgentAccount } from '../hooks/use-account.hook';
import { ExecutionComponent } from './execution.component';

const claude = { provider: 'claude-code', auth: 'subscription' } as const;
const ALL: readonly Connection[] = [
  { ...claude, id: 'claude-casa', label: 'Casa' },
  { ...claude, id: 'claude-obra', label: 'Obra' },
  { provider: 'codex', auth: 'subscription', id: 'codex', label: 'Codex' },
];

interface State {
  readonly account?: string;
  readonly pending?: boolean;
  readonly missing?: boolean;
  /** O que o hook daria diferente (nenhuma conta, fora de um projeto). */
  readonly over?: Partial<AgentAccount>;
}

/** A conta do agente como o hook a daria; cada conta escolhida fica anotada em `chosen`. */
function accountOf(state: State, chosen: string[]): AgentAccount {
  return {
    accounts: { all: ALL, account: state.account, chooseAccount: (id) => chosen.push(id) },
    pending: state.pending ?? false,
    missing: state.missing ?? false,
    dirty: false,
    save: async () => {},
    discard: () => {},
    ...state.over,
  };
}

function shown(state: State, provider = 'claude-code') {
  const chosen: string[] = [];
  const connected: string[] = [];
  const { container } = render(
    <ExecutionComponent
      account={accountOf(state, chosen)}
      onConnect={() => connected.push('connect')}
      provider={provider}
    />,
  );
  return { chosen, connected, container, view: within(container) };
}

describe('ExecutionComponent', () => {
  test('[AGEXEC-BUS-U01] the button shows the account it runs with and opens the accounts of the provider of the model', () => {
    document.documentElement.lang = 'en';
    const { view, chosen } = shown({ account: 'claude-casa' });
    const button = view.getByRole('button', { name: 'Run account' });
    expect(button.textContent).toBe('Casa');
    fireEvent.click(button);
    expect(view.getByText('Only for you, on this machine').tagName).toBe('SPAN');
    expect(view.queryByText('Codex')).toBeNull();
    expect(view.queryByRole('button', { name: 'Connect an account' })).toBeNull();
    fireEvent.click(view.getByRole('button', { name: /Obra/ }));
    expect(chosen).toStrictEqual(['claude-obra']);
  });

  test('[AGEXEC-BUS-U02] pending, it asks to choose; without an account of the provider, the way to the connections', () => {
    document.documentElement.lang = 'en';
    const pending = shown({ pending: true });
    expect(pending.view.getByRole('button', { name: 'Run account' }).textContent).toBe(
      'Choose account',
    );
    pending.container.remove();
    const missing = shown({ missing: true }, 'gemini');
    fireEvent.click(missing.view.getByRole('button', { name: 'Run account' }));
    expect(missing.view.getByRole('button', { name: 'Run account' }).textContent).toBe(
      'No account',
    );
    fireEvent.click(missing.view.getByRole('button', { name: 'Connect an account' }));
    expect(missing.connected).toStrictEqual(['connect']);
  });

  test('[AGEXEC-BUS-U03] outside a project, or without the person in git, there is no button', () => {
    document.documentElement.lang = 'en';
    const { container } = shown({ over: { accounts: undefined } });
    expect(container.childElementCount).toBe(0);
  });
});
