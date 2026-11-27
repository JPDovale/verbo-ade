import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useDraft } from '../../agents/hooks/use-draft.hook';
import { StarterComponent } from './starter.component';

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
const home: Connection = {
  id: 'claude-code-casa',
  provider: 'claude-code',
  label: 'Casa',
  auth: 'api-key',
};

/**
 * O começo de um chat com um rascunho de verdade, nos provedores das contas dadas; `seen` recebe o
 * runtime a cada render, e `connects` cada pedido de ir às conexões.
 */
function Harness({
  connections,
  selected,
  onChoose = () => {},
  seen = [],
  connects = [],
}: {
  readonly connections: readonly Connection[];
  readonly selected: string | undefined;
  readonly onChoose?: (id: string) => void;
  readonly seen?: unknown[];
  readonly connects?: string[];
}) {
  const editor = useDraft(
    [],
    undefined,
    connections.map((connection) => connection.provider),
  );
  seen.push(editor.runtime);
  return (
    <StarterComponent
      connections={connections}
      editor={editor}
      onChoose={onChoose}
      onConnect={() => connects.push('connect')}
      selected={selected}
    />
  );
}

describe('StarterComponent', () => {
  test('[CHSTRC-BUS-U01] with no account connected, the model picker leads to the connections', () => {
    document.documentElement.lang = 'en';
    const connects: string[] = [];
    const seen: unknown[] = [];
    const { container } = render(
      <Harness connections={[]} connects={connects} seen={seen} selected={undefined} />,
    );
    const view = within(container);
    const model = view.getByRole('button', { name: 'Model' });
    expect(model.textContent).toBe('No account connected');
    expect(view.queryByRole('button', { name: 'Account' })).toBe(null);
    expect(view.queryByRole('button', { name: 'Permission mode' })).toBe(null);
    fireEvent.click(model);
    fireEvent.click(view.getByText('Connect a provider'));
    expect(connects).toStrictEqual(['connect']);
    expect(seen.at(-1)).toBe(undefined);
  });

  test('[CHSTRC-BUS-U02] shows the chosen account with the mark of its provider, and choosing another hands it over', () => {
    const chosen: string[] = [];
    const { container } = render(
      <Harness
        connections={[personal, home]}
        onChoose={(id) => chosen.push(id)}
        selected="claude-code-pessoal"
      />,
    );
    const view = within(container);
    const account = view.getByRole('button', { name: 'Account' });
    expect(account.textContent).toBe('Pessoal');
    expect(account.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(
      'Claude Code',
    );
    fireEvent.click(account);
    fireEvent.click(view.getByText('Casa'));
    expect(chosen).toStrictEqual(['claude-code-casa']);
  });

  test('[CHSTRC-BUS-U03] with no account chosen, the picker asks for one', () => {
    const { container } = render(<Harness connections={[home]} selected={undefined} />);
    expect(within(container).getByRole('button', { name: 'Account' }).textContent).toBe(
      'Choose an account',
    );
  });

  test('[CHSTRC-BUS-U04] picks the model, the effort and the permissions of the provider, like an agent', () => {
    const seen: unknown[] = [];
    const { container } = render(
      <Harness connections={[personal, work]} seen={seen} selected="claude-code-pessoal" />,
    );
    const view = within(container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('Opus 5.5');
    expect(view.getByRole('button', { name: 'Effort' }).textContent).toBe('High');
    expect(view.getByRole('button', { name: 'Permission mode' }).textContent).toBe('Ask');
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    fireEvent.click(view.getByRole('button', { name: 'GPT-6.2 Sol' }));
    expect(view.queryByRole('button', { name: 'Permission mode' })).toBe(null);
    expect(view.getByRole('button', { name: 'Sandbox' }).textContent).toBe('Write in the folder');
    expect(seen.at(-1)).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      networkAccess: false,
      webSearch: 'disabled',
    });
  });
});
