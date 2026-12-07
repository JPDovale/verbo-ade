import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import { PullsComponent } from './pulls.component';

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

/** O que todo gatilho da lista mostra além do arquivo. */
const SHOWN = {
  project: '/home/ana/loja',
  armed: true,
  next: null,
  running: false,
};

const RUN = {
  scheduled: '2026-12-03T09:00:00.000Z',
  at: '2026-12-03T09:00:00.000Z',
  late: false,
  manual: false,
  chat: 'prs-chat',
};

/** O gatilho de horário e o da fila dos pull requests do projeto. */
const TRIGGERS: readonly Trigger[] = [
  {
    ...SHOWN,
    slug: 'revisao',
    name: 'Review',
    agent: 'vega',
    cron: '0 9 * * *',
    timezone: 'UTC',
    runs: [],
  },
  {
    ...SHOWN,
    slug: 'prs',
    name: 'PR review',
    agent: 'vega',
    on: 'pull-requests',
    reviewers: ['ana'],
    runs: [RUN],
  },
];

/** A seção, com a lista do projeto respondida pela ponte e cada pedido anotado. */
function pulls() {
  document.documentElement.lang = 'en';
  const calls: unknown[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(ok({ triggers: TRIGGERS, invalid: [] }));
  });
  const opened: string[] = [];
  const { container } = render(
    <PullsComponent
      agents={[VEGA]}
      onOpen={(chat, project) => opened.push(`${project}#${chat}`)}
      project="/home/ana/loja"
    />,
  );
  return { calls, opened, view: within(container) };
}

describe('PullsComponent (triggers)', () => {
  test('[TGPULL-BUS-U01] in the settings of the project, only the pull request triggers, and their chats open', async () => {
    const { calls, opened, view } = pulls();
    expect(view.getByText('Pull request review').tagName).toBe('P');
    await waitFor(() => expect(view.getByText('PR review').tagName).toBe('SPAN'));
    expect(view.queryByText('Review')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Open the chat' }));
    expect(opened).toStrictEqual(['/home/ana/loja#prs-chat']);
    expect(calls).toStrictEqual([
      { channel: 'triggers:list', input: { project: '/home/ana/loja' } },
    ]);
  });

  test('[TGPULL-BUS-U02] a new one opens already in the pull requests mode', async () => {
    const { view } = pulls();
    await waitFor(() => expect(view.getByText('PR review').tagName).toBe('SPAN'));
    fireEvent.click(view.getByRole('button', { name: 'New trigger' }));
    expect(view.getByRole('button', { name: 'Pull requests' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(view.queryByLabelText('Time zone')).toBe(null);
  });
});
