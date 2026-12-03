import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger, TriggerFile } from '../../../../../shared/schemas/trigger.schema';
import { EditorComponent } from './editor.component';

const NEXT = ['2026-12-04T12:00:00.000Z'];

/** Um agente do Claude Code com o slug e o nome dados. */
function agentOf(slug: string, name: string): Agent {
  return {
    slug,
    name,
    description: '',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'acceptEdits',
      allowedTools: [],
      disallowedTools: [],
    },
    systemPrompt: '',
  };
}

const VEGA = agentOf('vega', 'Vega');

/** O formulário, com a prévia respondida, anotando o que vai ser gravado e o cancelar. */
function editor(agents: readonly Agent[], trigger?: Trigger, failure: string | null = null) {
  document.documentElement.lang = 'en';
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ next: NEXT })));
  const saved: TriggerFile[] = [];
  const cancelled: string[] = [];
  const { container } = render(
    <EditorComponent
      agents={agents}
      onCancel={() => cancelled.push('cancel')}
      onSave={(file) => {
        saved.push(file);
        return Promise.resolve(failure);
      }}
      trigger={trigger}
    />,
  );
  return { saved, cancelled, view: within(container) };
}

describe('EditorComponent (triggers)', () => {
  test('[TGEDIT-BUS-U01] a new one with a single agent: the name, the schedule and the next times, and saving hands the file', async () => {
    const { view, saved } = editor([VEGA]);
    expect(view.queryByLabelText('Agent')).toBe(null);
    const save = view.getByRole('button', { name: 'Save' });
    expect(save.hasAttribute('disabled')).toBe(true);
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Morning review' } });
    fireEvent.click(view.getByRole('button', { name: 'Weekdays' }));
    fireEvent.change(view.getByLabelText('Time (HH:MM)'), { target: { value: '08:30' } });
    fireEvent.change(view.getByLabelText('Time zone'), { target: { value: 'UTC' } });
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    expect(view.getByText('Next times · 30 8 * * 1-5').tagName).toBe('P');
    fireEvent.click(save);
    await waitFor(() =>
      expect(saved).toStrictEqual([
        { name: 'Morning review', agent: 'vega', cron: '30 8 * * 1-5', timezone: 'UTC' },
      ]),
    );
  });

  test('[TGEDIT-BUS-U02] the cron mode takes the expression as written, and the weekly one the day', async () => {
    const { view, saved } = editor([VEGA]);
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Cleanup' } });
    fireEvent.click(view.getByRole('button', { name: 'Every week' }));
    fireEvent.click(view.getByRole('button', { name: 'Fri' }));
    await waitFor(() => expect(view.getByText('Next times · 0 9 * * 5').tagName).toBe('P'));
    fireEvent.click(view.getByRole('button', { name: 'Cron' }));
    fireEvent.change(view.getByLabelText('Cron expression (minute hour day month weekday)'), {
      target: { value: '*/30 * * * *' },
    });
    await waitFor(() => expect(view.getByText('Next times · */30 * * * *').tagName).toBe('P'));
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(saved.map((file) => file.cron)).toStrictEqual(['*/30 * * * *']));
  });

  test('[TGEDIT-BUS-U03] with more than one agent, the agent is a choice; editing starts from the trigger', async () => {
    const trigger: Trigger = {
      project: '/home/ana/loja',
      slug: 'revisao',
      name: 'Review',
      agent: 'sirius',
      cron: '0 * * * *',
      timezone: 'UTC',
      armed: true,
      next: null,
      running: false,
      runs: [],
    };
    const { view, saved } = editor([VEGA, agentOf('sirius', 'Sirius')], trigger);
    expect(view.getByRole('button', { name: 'Agent' }).textContent).toBe('Sirius');
    expect(view.getByRole('button', { name: 'Every hour' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const save = view.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);
    await waitFor(() =>
      expect(saved).toStrictEqual([
        { name: 'Review', agent: 'sirius', cron: '0 * * * *', timezone: 'UTC' },
      ]),
    );
  });

  test('[TGEDIT-BUS-U04] what the server refuses shows under the form, and cancel asks to close', async () => {
    const { view, cancelled } = editor([VEGA], undefined, 'O agente vega não está neste projeto.');
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Review' } });
    const save = view.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);
    await waitFor(() =>
      expect(view.getByText('O agente vega não está neste projeto.').tagName).toBe('P'),
    );
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(cancelled).toStrictEqual(['cancel']);
  });
});
