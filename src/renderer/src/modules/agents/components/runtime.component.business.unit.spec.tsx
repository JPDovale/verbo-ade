import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent, Runtime } from '../../../../../shared/schemas/agent.schema';
import { RuntimeComponent } from './runtime.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const PROJECT = '/home/ana/loja';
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
const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
};
const codexAccount = { id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' };

describe('RuntimeComponent', () => {
  test('[PJRUNC-BUS-U01] without an account of the default provider, it warns and says where the choice is saved', async () => {
    mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {} }),
      'connections:list': ok({ connections: [codexAccount] }),
    });
    const { container } = render(
      <RuntimeComponent agent={vega} onConnect={vi.fn()} project={PROJECT} />,
    );
    const view = within(container);
    expect(await view.findByText(/No Claude Code account is connected here/)).toBeInstanceOf(
      HTMLElement,
    );
    expect(view.getByText(/\.verbo\/people\/ana\.yaml/)).toBeInstanceOf(HTMLElement);
    expect(view.getByText('Project default')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Yours')).toBe(null);
  });

  test('[PJRUNC-BUS-U02] choosing another runtime saves it for the person; back to the default clears it', async () => {
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {} }),
      'projects:choose': ok({ runtimes: {} }),
      'connections:list': ok({ connections: [codexAccount] }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(
      <RuntimeComponent agent={vega} onConnect={vi.fn()} project={PROJECT} />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Change' }));
    answers['projects:mine'] = ok({ person: 'ana', runtimes: { vega: CODEX } });
    fireEvent.click(await view.findByText('Use this runtime'));
    expect(await view.findByText('Yours')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText(/No .* account is connected here/)).toBe(null);
    const chosen = calls.find((call) => call.channel === 'projects:choose');
    expect(chosen?.input).toStrictEqual({
      path: PROJECT,
      agent: 'vega',
      runtime: {
        provider: 'codex',
        model: 'gpt-6.2-sol',
        reasoningEffort: 'high',
        approvalPolicy: 'on-request',
        sandbox: 'workspace-write',
        networkAccess: false,
        webSearch: 'disabled',
      },
    });
    answers['projects:mine'] = ok({ person: 'ana', runtimes: {} });
    fireEvent.click(view.getByText('Back to the default'));
    await waitFor(() => expect(view.queryByText('Yours')).toBe(null));
    expect(calls.filter((call) => call.channel === 'projects:choose').at(-1)?.input).toStrictEqual({
      path: PROJECT,
      agent: 'vega',
      runtime: null,
    });
  });

  test('[PJRUNC-BUS-U03] without a git user.name, it says how to set it and offers no change', async () => {
    mainAnswering({
      'projects:mine': ok({ person: null, runtimes: {} }),
      'connections:list': ok({ connections: [] }),
    });
    const { container } = render(
      <RuntimeComponent agent={vega} onConnect={vi.fn()} project={PROJECT} />,
    );
    const view = within(container);
    expect(await view.findByText(/git config user\.name/)).toBeInstanceOf(HTMLElement);
    expect(view.queryByRole('button', { name: 'Change' })).toBe(null);
  });
});
