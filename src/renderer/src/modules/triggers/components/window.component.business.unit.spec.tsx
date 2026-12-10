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
/** Uma pasta do contexto da loja, aberta nesta máquina. */
const API = { path: '/repos/api', name: 'API', person: 'ana', primary: SHOP.path };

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

/** A página do contexto dado (sem projeto, a Pessoal), anotando os chats abertos. */
function page(project?: string) {
  document.documentElement.lang = 'en';
  const opened: string[] = [];
  const { container } = render(
    <WindowComponent
      close={<></>}
      onOpen={(chat, path) => opened.push(`${path}#${chat}`)}
      project={project}
    />,
  );
  return { opened, view: within(container) };
}

describe('WindowComponent (triggers)', () => {
  test('[TGWIND-BUS-U01] only the triggers of the project of the context, with its agents, a new one or a pull request review, and none of another project', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [SHOP, SITE], invalid: [] }),
      'triggers:list': ok({
        triggers: [REVIEW],
        invalid: [{ project: SITE.path, path: '.verbo/triggers/ruim.yaml', message: 'cron: ruim' }],
      }),
      'agents:list': ok({ agents: [VEGA], invalid: [], revisions: {} }),
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    });
    const { view, opened } = page(SHOP.path);
    expect(view.getByText('Automations').tagName).toBe('SPAN');
    await waitFor(() => expect(view.getByText('Loja').tagName).toBe('SPAN'));
    expect(view.queryByText('Site')).toBe(null);
    await waitFor(() => expect(view.getByText('Review').tagName).toBe('SPAN'));
    expect(view.queryByText('.verbo/triggers/ruim.yaml: cron: ruim')).toBe(null);
    expect(view.getAllByRole('button', { name: 'Pull request review' })).toHaveLength(1);
    fireEvent.click(view.getByRole('button', { name: 'Open the chat' }));
    expect(opened).toStrictEqual(['/home/ana/loja#revisao-chat']);
  });

  test('[TGWIND-BUS-U02] in the personal context, asks for a project, even with projects open, and lists none', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [SHOP, SITE], invalid: [] }),
      'triggers:list': ok({ triggers: [REVIEW], invalid: [] }),
    });
    const { view } = page();
    await waitFor(() =>
      expect(view.getByText('Open a project to create triggers.').tagName).toBe('P'),
    );
    expect(view.queryByText('Loja')).toBe(null);
  });

  test('[TGWIND-BUS-U03] the files of the project of the context that do not read are said in its page', async () => {
    mainAnswering({
      'projects:list': ok({ projects: [SHOP, SITE], invalid: [] }),
      'triggers:list': ok({
        triggers: [],
        invalid: [{ project: SITE.path, path: '.verbo/triggers/ruim.yaml', message: 'cron: ruim' }],
      }),
      'agents:list': ok({ agents: [VEGA], invalid: [], revisions: {} }),
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    });
    const { view } = page(SITE.path);
    await waitFor(() => expect(view.getByText('Site').tagName).toBe('SPAN'));
    expect(view.getByText('.verbo/triggers/ruim.yaml: cron: ruim').tagName).toBe('P');
    expect(view.queryByText('Open a project to create triggers.')).toBe(null);
  });

  test('[TGWIND-BUS-U04] the triggers of each open folder of the context come in a group of their own, after the project of the context', async () => {
    const nightly: Trigger = {
      ...REVIEW,
      project: API.path,
      slug: 'noite',
      name: 'Nightly',
      runs: [],
    };
    mainAnswering({
      'projects:list': ok({ projects: [API, SHOP, SITE], invalid: [] }),
      'triggers:list': ok({ triggers: [REVIEW, nightly], invalid: [] }),
      'agents:list': ok({ agents: [VEGA], invalid: [], revisions: {} }),
      'rooms:list': ok({ rooms: [], invalid: [], revisions: {} }),
    });
    const { view } = page(SHOP.path);
    await waitFor(() => expect(view.getByText('Nightly').tagName).toBe('SPAN'));
    expect(view.getByText('Review').tagName).toBe('SPAN');
    expect(view.getByText('Loja').compareDocumentPosition(view.getByText('API'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(view.queryByText('Site')).toBe(null);
    expect(view.getAllByRole('button', { name: 'Pull request review' })).toHaveLength(2);
  });
});
