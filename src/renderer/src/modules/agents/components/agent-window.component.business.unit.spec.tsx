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

/** A janela do agente na pasta pessoal, anotando o que ela grava. */
function opened(refusal: string | null = null) {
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
      project={undefined}
    />,
  );
  return { saved, view: within(container) };
}

describe('AgentWindowComponent', () => {
  test('[AGWIND-BUS-U01] a change says it is unsaved in the header; save writes the edited agent', async () => {
    document.documentElement.lang = 'en';
    const { view, saved } = opened();
    expect(await view.findByText('Opus 5.5')).toBeInstanceOf(HTMLSpanElement);
    expect(view.getByRole('heading', { name: 'Revisora' }).tagName).toBe('H1');
    fireEvent.change(view.getByLabelText('Description'), { target: { value: 'Revisa diffs.' } });
    expect(view.getByRole('banner').textContent).toBe('RevisoraVegaUnsaved changesDiscardSave');
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toStrictEqual({ ...VEGA, description: 'Revisa diffs.' });
  });

  test('[AGWIND-BUS-U02] discard brings back what is saved; a refused save shows why', async () => {
    document.documentElement.lang = 'en';
    const { view } = opened('O arquivo mudou por fora.');
    expect(await view.findByText('Opus 5.5')).toBeInstanceOf(HTMLSpanElement);
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Outra' } });
    fireEvent.click(view.getByRole('button', { name: 'Discard' }));
    expect(view.getByDisplayValue('Revisora')).toBe(view.getByLabelText('Agent name'));
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Outra' } });
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    expect(await view.findByText('O arquivo mudou por fora.')).toBeInstanceOf(HTMLParagraphElement);
  });
});
