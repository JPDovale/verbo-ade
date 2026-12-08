import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useConnections } from '../../settings/hooks/use-connections.hook';
import { useSeats } from '../hooks/use-seats.hook';
import { MineWindowComponent } from './mine-window.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve({ ...HARNESSES, ...BRANCHES, ...answers }[channel]);
    }),
  );
  return calls;
}

const PROJECT = '/home/ana/loja';
const BRANCHES: Record<string, unknown> = {
  'projects:branches': ok({ branches: ['main', 'dev'], current: 'dev', base: 'main' }),
  'projects:folders': ok({ folders: [], primary: null }),
  'triggers:list': ok({ triggers: [], invalid: [] }),
};
const vega: Agent = {
  slug: 'vega',
  name: 'Vega',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};
const rigel: Agent = {
  slug: 'rigel',
  name: 'Rigel',
  description: '',
  runtime: {
    provider: 'codex',
    model: 'gpt-6.2-sol',
    reasoningEffort: 'high',
    approvalPolicy: 'on-request',
    sandbox: 'workspace-write',
  },
  systemPrompt: '',
};
const claude = { provider: 'claude-code', auth: 'subscription' } as const;
const CONNECTIONS = ok({
  connections: [
    { ...claude, id: 'claude-casa', label: 'Casa' },
    { ...claude, id: 'claude-obra', label: 'Obra' },
  ],
});

/** A janela como a seção a monta: com o arquivo da pessoa no projeto. */
function Host({
  agents,
  onConnect,
}: {
  readonly agents: readonly Agent[];
  readonly onConnect: () => void;
}) {
  const seats = useSeats(PROJECT, agents, useConnections().state);
  return (
    <MineWindowComponent
      agents={agents}
      close={null}
      onConnect={onConnect}
      onOpen={vi.fn()}
      project={PROJECT}
      seats={seats}
    />
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

describe('MineWindowComponent', () => {
  test('[PJMWNC-BUS-U01] an agent with more than one account of its provider is pending until the person picks one', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'projects:pick': ok({ accounts: { vega: 'claude-obra' } }),
      'connections:list': CONNECTIONS,
    };
    const calls = mainAnswering(answers);
    const { container } = render(<Host agents={[vega]} onConnect={vi.fn()} />);
    const view = within(container);
    expect(await view.findByText('Pending: choose the account')).toBeInstanceOf(HTMLElement);
    expect(view.getByText(/\.verbo\/people\/ana\.yaml/)).toBeInstanceOf(HTMLElement);
    answers['projects:mine'] = ok({
      person: 'ana',
      runtimes: {},
      accounts: { vega: 'claude-obra' },
    });
    fireEvent.click(view.getByRole('button', { name: 'Account' }));
    fireEvent.click(await view.findByRole('button', { name: 'Obra' }));
    await waitFor(() => expect(view.queryByText('Pending: choose the account')).toBe(null));
    expect(view.getByRole('button', { name: 'Account' }).textContent).toBe('Obra');
    expect(calls.find((call) => call.channel === 'projects:pick')?.input).toStrictEqual({
      path: PROJECT,
      agent: 'vega',
      connection: 'claude-obra',
    });
  });

  test('[PJMWNC-BUS-U02] without an account of the provider, it says so and the button leads to the connections', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'connections:list': CONNECTIONS,
    });
    const onConnect = vi.fn();
    const { container } = render(<Host agents={[rigel]} onConnect={onConnect} />);
    const view = within(container);
    expect(await view.findByText('No Codex account is connected here.')).toBeInstanceOf(
      HTMLElement,
    );
    fireEvent.click(view.getByRole('button', { name: 'Connect an account' }));
    expect(onConnect.mock.calls).toStrictEqual([[]]);
  });

  test('[PJMWNC-BUS-U03] without a git user.name there is no account to choose, and a refused pick shows the error', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'projects:mine': ok({ person: null, runtimes: {}, accounts: {} }),
      'connections:list': CONNECTIONS,
    });
    const { container, unmount } = render(<Host agents={[vega]} onConnect={vi.fn()} />);
    const view = within(container);
    expect(await view.findByText(/git config user\.name/)).toBeInstanceOf(HTMLElement);
    expect(view.queryByRole('button', { name: 'Account' })).toBe(null);
    unmount();
    mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'projects:pick': fail({ code: 'not-found', message: 'Não há conta "claude-obra".' }),
      'connections:list': CONNECTIONS,
    });
    const again = within(render(<Host agents={[vega]} onConnect={vi.fn()} />).container);
    fireEvent.click(await again.findByRole('button', { name: 'Account' }));
    fireEvent.click(await again.findByRole('button', { name: 'Obra' }));
    expect(await again.findByText('Não há conta "claude-obra".')).toBeInstanceOf(HTMLElement);
  });

  test('[PJMWNC-BUS-U04] a project without agents says so', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'connections:list': CONNECTIONS,
    });
    const { container } = render(<Host agents={[]} onConnect={vi.fn()} />);
    expect(await within(container).findByText('This project has no agents yet.')).toBeInstanceOf(
      HTMLElement,
    );
  });

  test('[PJMWNC-BUS-U05] the settings of the project start with its base branch', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'connections:list': CONNECTIONS,
    });
    const { container, unmount } = render(<Host agents={[]} onConnect={vi.fn()} />);
    const view = within(container);
    await waitFor(() =>
      expect(view.getByRole('button', { name: 'Base branch' }).textContent).toBe('main'),
    );
    expect(view.getByRole('banner').textContent).toBe('Project settings');
    expect(calls.find((call) => call.channel === 'projects:branches')?.input).toStrictEqual({
      path: PROJECT,
    });
    unmount();
  });
});
