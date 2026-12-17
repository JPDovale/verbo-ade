import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useDraft } from '../hooks/use-draft.hook';
import { ApprovalComponent } from './approval.component';

/** Um agente de projeto, com a opção de pedir aprovações como tarefa delegada dada. */
function agentOf(option: Pick<Agent, 'requestApproval'>): Agent {
  return {
    slug: 'polaris',
    name: 'Polaris',
    description: '',
    codename: 'Polaris',
    avatar: { icon: 'compass', color: 'cyan' },
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
    systemPrompt: 'Você orquestra.',
    ...option,
  };
}

/** A opção com um rascunho de verdade do agente; o que vai ser gravado aparece em JSON embaixo. */
function Harness({ agent }: { readonly agent: Agent }) {
  const editor = useDraft([agent], () => 0, undefined, agent);
  return (
    <>
      <ApprovalComponent editor={editor} />
      <output>{JSON.stringify(editor.agent?.requestApproval ?? null)}</output>
    </>
  );
}

/** A opção na tela, depois que os harnesses chegam do servidor. */
async function shown(agent: Agent) {
  const { container } = render(<Harness agent={agent} />);
  await act(() => Promise.resolve());
  return { view: within(container), saved: () => container.querySelector('output')?.textContent };
}

beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

describe('ApprovalComponent', () => {
  test('[APPROV-BUS-U01] shows the title, the label and the explanation of the catalog, with the switch as the draft has it', async () => {
    document.documentElement.lang = 'en';
    const { view } = await shown(agentOf({ requestApproval: true }));
    expect(view.getByText('Approval from the person').tagName).toBe('P');
    expect(view.getByText('Ask for approval also as a delegated task').tagName).toBe('SPAN');
    expect(
      view.getByText(
        'With the option, the agent can ask the person, in a delegated task, to approve items an eval points out. Only what the person checks is approved. Subagents never ask.',
      ).tagName,
    ).toBe('SPAN');
    expect(
      view
        .getByRole('switch', { name: 'Ask for approval also as a delegated task' })
        .getAttribute('aria-checked'),
    ).toBe('true');
  });

  test('[APPROV-BUS-U02] an agent without the option shows the switch off', async () => {
    document.documentElement.lang = 'en';
    const { view, saved } = await shown(agentOf({}));
    expect(
      view
        .getByRole('switch', { name: 'Ask for approval also as a delegated task' })
        .getAttribute('aria-checked'),
    ).toBe('false');
    expect(saved()).toBe('null');
  });

  test('[APPROV-BUS-U03] pressing turns the option on in the draft and, again, off, taking it out of the agent', async () => {
    document.documentElement.lang = 'en';
    const { view, saved } = await shown(agentOf({}));
    const toggle = view.getByRole('switch', { name: 'Ask for approval also as a delegated task' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(saved()).toBe('true');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(saved()).toBe('null');
  });

  test('[APPROV-BUS-U04] in Portuguese, the texts come from the pt catalog', async () => {
    document.documentElement.lang = 'pt';
    const { view } = await shown(agentOf({ requestApproval: true }));
    expect(view.getByText('Aprovação da pessoa').tagName).toBe('P');
    expect(
      view
        .getByRole('switch', { name: 'Pedir aprovação também como tarefa delegada' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      view.getByText(
        'Com a opção, o agente pode pedir à pessoa, numa tarefa delegada, a aprovação de itens que um eval aponta. Só o que a pessoa marcar fica aprovado. Subagentes nunca pedem.',
      ).tagName,
    ).toBe('SPAN');
  });
});
