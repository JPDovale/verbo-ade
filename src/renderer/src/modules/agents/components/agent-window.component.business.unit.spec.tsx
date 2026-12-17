import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { AgentWindowComponent } from './agent-window.component';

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
};

beforeEach(() => {
  window.verbo = bridgeOf(
    verboContracts,
    ScriptedMock.answering((channel) =>
      Promise.resolve(
        {
          'agents:scripts': ok({ scripts: {} }),
          'connections:list': ok({ connections: [] }),
        }[channel],
      ),
    ),
  );
});

/** A janela do agente (na pasta pessoal, sem o projeto), anotando o que ela grava. */
function opened(refusal: string | null = null, project: string | undefined = undefined) {
  const saved: Agent[] = [];
  const { container } = render(
    <AgentWindowComponent
      agent={VEGA}
      close={null}
      onConnect={() => {}}
      onOpen={() => {}}
      onSave={(agent) => {
        saved.push(agent);
        return Promise.resolve(refusal);
      }}
      project={project}
    />,
  );
  return { saved, view: within(container) };
}

describe('AgentWindowComponent', () => {
  test('[AGWIND-BUS-U01] the prompt alone in a box with how it runs below it; the settings hold who it is and the servers; a change says it is unsaved beside the save, inside the frame; save writes the edited agent', async () => {
    document.documentElement.lang = 'en';
    const { view, saved } = opened();
    expect(await view.findByText('Opus 5.5')).toBeInstanceOf(HTMLSpanElement);
    const box = view.getByRole('textbox', { name: 'What this agent does' }).parentElement;
    expect(box?.contains(view.getByRole('button', { name: 'Effort' }))).toBe(true);
    expect(view.queryByLabelText('Name')).toBeNull();
    expect(view.queryByText('MCP servers')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    expect(view.getByText('MCP servers').tagName).toBe('P');
    expect(view.queryByRole('textbox', { name: 'What this agent does' })).toBeNull();
    fireEvent.change(view.getByLabelText('Description'), { target: { value: 'Revisa diffs.' } });
    expect(view.getByRole('banner').textContent).toBe('Revisora');
    expect(view.getByText('Unsaved changes').parentElement).toBe(
      view.getByRole('button', { name: 'Save' }).parentElement,
    );
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toStrictEqual({ ...VEGA, description: 'Revisa diffs.' });
  });

  test('[AGWIND-BUS-U02] discard brings back what is saved; a refused save shows why', async () => {
    document.documentElement.lang = 'en';
    const { view } = opened('O arquivo mudou por fora.');
    expect(await view.findByText('Opus 5.5')).toBeInstanceOf(HTMLSpanElement);
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Outra' } });
    fireEvent.click(view.getByRole('button', { name: 'Discard' }));
    expect(view.getByDisplayValue('Revisora')).toBe(view.getByLabelText('Name'));
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Outra' } });
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    expect(await view.findByText('O arquivo mudou por fora.')).toBeInstanceOf(HTMLParagraphElement);
  });

  test('[AGWIND-BUS-U03] the option to ask for approvals as a delegated task shows only for an agent of a project, and saving writes it', async () => {
    document.documentElement.lang = 'en';
    const personal = opened();
    expect(await personal.view.findByText('Opus 5.5')).toBeInstanceOf(HTMLSpanElement);
    fireEvent.click(personal.view.getByRole('button', { name: 'Settings' }));
    expect(personal.view.getByText('MCP servers').tagName).toBe('P');
    expect(personal.view.queryByText('Approval from the person')).toBeNull();
    const { view, saved } = opened(null, '/projetos/loja');
    expect(await view.findByText('Opus 5.5')).toBeInstanceOf(HTMLSpanElement);
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    expect(view.getByText('Approval from the person').tagName).toBe('P');
    fireEvent.click(
      view.getByRole('switch', { name: 'Ask for approval also as a delegated task' }),
    );
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toStrictEqual({ ...VEGA, requestApproval: true });
  });
});
