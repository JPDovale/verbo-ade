import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { AgentComponent } from './agent.component';

const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { shape: 'hexa', color: 'cyan' },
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

describe('AgentComponent', () => {
  test('[AGENT-BUS-U01] shows the floating mascot, the name, the codename, the model with the effort, and the prompt', () => {
    const { container } = render(<AgentComponent agent={vega} />);
    const view = within(container);
    expect(container.querySelector('[data-mascot]')?.getAttribute('class')).toBe(
      'shrink-0 overflow-visible size-28 motion-safe:animate-float',
    );
    expect(container.querySelector('[data-mascot] > path')?.getAttribute('class')).toBe(
      'fill-mascot-cyan stroke-mascot-cyan',
    );
    expect(view.getByText('Revisora').className).toBe('text-base font-semibold text-text');
    expect(view.getByText('Codename: Vega').tagName).toBe('P');
    expect(view.getByText('claude-opus-5-5 · Extra high').tagName).toBe('SPAN');
    expect(view.getByText('Revisa PRs.').className).toBe('text-sm text-text');
  });

  test('[AGENT-BUS-U02] an agent without codename nor avatar gets the default mascot, and an empty prompt says so', () => {
    const { container } = render(<AgentComponent agent={plain} />);
    const view = within(container);
    expect(container.querySelector('[data-mascot]')?.getAttribute('data-mascot')).toBe('classic');
    expect(view.queryByText(/Codename/u)).toBe(null);
    expect(view.getByText('gpt-6-luna · Minimal').tagName).toBe('SPAN');
    expect(view.getByText('No prompt yet.').className).toBe('text-sm text-faint');
  });
});
