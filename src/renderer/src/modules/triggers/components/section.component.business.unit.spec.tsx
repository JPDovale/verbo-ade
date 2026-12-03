import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import { SectionComponent } from './section.component';

const VEGA: Agent = {
  slug: 'vega',
  name: 'Vega',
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

/** Um gatilho do projeto, do agente dado. */
function triggerOf(slug: string, name: string, agent: string): Trigger {
  return {
    project: '/home/ana/loja',
    slug,
    name,
    agent,
    cron: '0 9 * * *',
    timezone: 'UTC',
    armed: true,
    next: null,
    running: false,
    runs: [
      {
        scheduled: '2026-12-03T09:00:00.000Z',
        at: '2026-12-03T09:00:00.000Z',
        late: false,
        manual: false,
        chat: `${slug}-chat`,
      },
    ],
  };
}

describe('SectionComponent (triggers)', () => {
  test('[TGSECT-BUS-U01] in the window of the agent, only the triggers that call it, and their chats open', async () => {
    document.documentElement.lang = 'en';
    const calls: unknown[] = [];
    window.verbo = bridgeOf(verboContracts, (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(
        ok({
          triggers: [
            triggerOf('revisao', 'Review', 'vega'),
            triggerOf('deploy', 'Deploy', 'sirius'),
          ],
          invalid: [],
        }),
      );
    });
    const opened: string[] = [];
    const { container } = render(
      <SectionComponent
        agent={VEGA}
        onOpen={(chat, project) => opened.push(`${project}#${chat}`)}
        project="/home/ana/loja"
      />,
    );
    const view = within(container);
    expect(view.getByText('Triggers').tagName).toBe('P');
    await waitFor(() => expect(view.getByText('Review').tagName).toBe('SPAN'));
    expect(view.queryByText('Deploy')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Open the chat' }));
    expect(opened).toStrictEqual(['/home/ana/loja#revisao-chat']);
    expect(calls).toStrictEqual([
      { channel: 'triggers:list', input: { project: '/home/ana/loja' } },
    ]);
  });
});
