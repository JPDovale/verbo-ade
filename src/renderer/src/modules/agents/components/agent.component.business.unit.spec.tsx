import { render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { AgentComponent } from './agent.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { icon: 'hexagon', color: 'cyan' },
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'xhigh',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: 'Revisa PRs.',
};

const plain: Agent = {
  slug: 'antigo',
  name: 'Antigo',
  description: '',
  runtime: {
    provider: 'codex',
    model: 'gpt-6-luna',
    reasoningEffort: 'minimal',
    approvalPolicy: 'never',
    sandbox: 'read-only',
  },
  systemPrompt: '',
};

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

describe('AgentComponent', () => {
  test('[AGENT-BUS-U01] shows the floating face, the name, the codename, the model with the effort, and the prompt', async () => {
    const { container } = render(<AgentComponent agent={vega} />);
    const view = within(container);
    expect(container.querySelector('[data-avatar]')?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-36 rounded-4xl ring-1 ring-line-strong text-mascot-cyan motion-safe:animate-float',
    );
    expect(container.querySelector('[data-avatar]')?.getAttribute('data-avatar')).toBe('hexagon');
    expect(view.getByText('Revisora').className).toBe('text-base font-medium text-text');
    expect(view.getByText('Codename: Vega').tagName).toBe('P');
    expect((await view.findByText('claude-opus-5-5 · Extra high')).tagName).toBe('SPAN');
    expect(view.getByText('Revisa PRs.').className).toBe('text-sm text-text');
  });

  test('[AGENT-BUS-U02] an agent without codename nor avatar gets the default icon, and an empty prompt says so', async () => {
    const { container } = render(<AgentComponent agent={plain} />);
    const view = within(container);
    expect(container.querySelector('[data-avatar]')?.getAttribute('data-avatar')).toBe('bot');
    expect(view.queryByText(/Codename/u)).toBe(null);
    expect((await view.findByText('gpt-6-luna · Minimal')).tagName).toBe('SPAN');
    expect(view.getByText('No prompt yet.').className).toBe('text-sm text-faint');
  });
});
