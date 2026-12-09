import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import { WindowComponent } from './window.component';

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

const SHOP = { path: '/home/ana/loja', name: 'Loja', person: 'ana' };
const SITE = { path: '/home/ana/site', name: 'Site', person: 'ana' };

const REVIEW: Trigger = {
  project: SHOP.path,
  slug: 'revisao',
  name: 'Review',
  agent: 'vega',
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
      chat: 'revisao-chat',
    },
  ],
};

/** A ponte de verdade, com o servidor respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

/** A página, anotando os chats abertos. */
function page() {
  document.documentElement.lang = 'en';
  const opened: string[] = [];
  const { container } = render(
    <WindowComponent close={<></>} onOpen={(chat, project) => opened.push(`${project}#${chat}`)} />,
  );
  return { opened, view: within(container) };
}

describe('WindowComponent (triggers)', () => {
  test('[TGWIND-BUS-U01] the triggers separated by open project, with the agents of each, a new one or a pull request review in each, and the files that do not read', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [SHOP, SITE], invalid: [] }),
      'triggers:list': ok({
        triggers: [REVIEW],
        invalid: [{ project: SITE.path, path: '.verbo/triggers/ruim.yaml', message: 'cron: ruim' }],
      }),
      'agents:list': ok({ agents: [VEGA], invalid: [], revisions: {} }),
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    });
    const { view, opened } = page();
    expect(view.getByText('Automations').tagName).toBe('SPAN');
    await waitFor(() => expect(view.getByText('Loja').tagName).toBe('SPAN'));
    expect(view.getByText('Site').tagName).toBe('SPAN');
    await waitFor(() => expect(view.getByText('Review').tagName).toBe('SPAN'));
    expect(view.getByText('.verbo/triggers/ruim.yaml: cron: ruim').tagName).toBe('P');
    expect(view.getAllByRole('button', { name: 'Pull request review' })).toHaveLength(2);
    fireEvent.click(view.getByRole('button', { name: 'Open the chat' }));
    expect(opened).toStrictEqual(['/home/ana/loja#revisao-chat']);
  });

  test('[TGWIND-BUS-U02] with no project open, asks for one', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [], invalid: [] }),
      'triggers:list': ok({ triggers: [], invalid: [] }),
    });
    const { view } = page();
    await waitFor(() =>
      expect(view.getByText('Open a project to create triggers.').tagName).toBe('P'),
    );
  });
});
