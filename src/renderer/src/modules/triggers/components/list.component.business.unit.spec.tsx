import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import type { Library } from '../hooks/use-library.hook';
import { ListComponent } from './list.component';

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

const REVIEW: Trigger = {
  project: '/home/ana/loja',
  slug: 'revisao',
  name: 'Review',
  agent: 'vega',
  cron: '0 9 * * 1-5',
  timezone: 'UTC',
  armed: true,
  next: null,
  running: false,
  runs: [],
};

/**
 * Os gatilhos de mentira: anotam cada ação (e os argumentos de cada `arm`, como vieram) e respondem
 * com o erro dado (ou nenhum).
 */
function libraryOf(error?: AppError) {
  const calls: unknown[] = [];
  const armed: unknown[] = [];
  const answer = (call: unknown): Promise<AppError | undefined> => {
    calls.push(call);
    return Promise.resolve(error);
  };
  const library: Library = {
    state: { status: 'ready', triggers: [REVIEW], invalid: [] },
    triggers: [REVIEW],
    save: (project, file, slug) => answer({ save: project, file, slug }),
    remove: (project, slug) => answer({ remove: project, slug }),
    arm: (...given) => {
      armed.push(given);
      const [project, slug, on, scope] = given;
      return answer({ arm: project, slug, on, scope });
    },
    fire: (project, slug) => answer({ fire: project, slug }),
  };
  return { calls, armed, library };
}

/** A lista com os gatilhos dados, anotando os chats abertos. */
function list(triggers: readonly Trigger[], library: Library, agents: readonly Agent[] = [VEGA]) {
  document.documentElement.lang = 'en';
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ next: [] })));
  const opened: string[] = [];
  const { container } = render(
    <ListComponent
      agents={agents}
      library={library}
      onOpen={(chat, project) => opened.push(`${project}#${chat}`)}
      project="/home/ana/loja"
      triggers={triggers}
    />,
  );
  return { opened, view: within(container) };
}

describe('ListComponent (triggers)', () => {
  test('[TGLIST-BUS-U01] with no trigger, only the card of a new one', () => {
    const { view } = list([], libraryOf().library);
    expect(view.queryByText('No trigger yet.')).toBe(null);
    expect(view.getByRole('button', { name: 'New trigger' }).tagName).toBe('BUTTON');
  });

  test('[TGLIST-BUS-U02] the actions of a row go to the triggers of the project', async () => {
    const { calls, library } = libraryOf();
    const { view } = list([{ ...REVIEW, person: true }], library);
    fireEvent.click(view.getByLabelText('On on this machine'));
    fireEvent.click(view.getByRole('button', { name: 'Run Review now' }));
    fireEvent.click(view.getByRole('button', { name: 'Remove Review' }));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { arm: '/home/ana/loja', slug: 'revisao', on: false, scope: 'machine' },
        { fire: '/home/ana/loja', slug: 'revisao' },
        { remove: '/home/ana/loja', slug: 'revisao' },
      ]),
    );
  });

  test('[TGLIST-BUS-U03] editing puts the form in the place of the row, and saving goes back to the row', async () => {
    const { calls, library } = libraryOf();
    const { view } = list([REVIEW], library);
    fireEvent.click(view.getByRole('button', { name: 'Edit Review' }));
    expect(view.queryByRole('button', { name: 'Edit Review' })).toBe(null);
    const save = view.getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save.hasAttribute('disabled')).toBe(false));
    fireEvent.click(save);
    await waitFor(() =>
      expect(view.getByRole('button', { name: 'Edit Review' }).tagName).toBe('BUTTON'),
    );
    expect(calls).toStrictEqual([
      {
        save: '/home/ana/loja',
        file: { name: 'Review', agent: 'vega', cron: '0 9 * * 1-5', timezone: 'UTC' },
        slug: 'revisao',
      },
    ]);
  });

  test('[TGLIST-BUS-U04] the error of an action shows under the list; with no agent there is no new one', async () => {
    const refused = { code: 'not-fired', message: 'A execução anterior ainda está rodando.' };
    const { library } = libraryOf(refused);
    const { view } = list([REVIEW], library, []);
    expect(view.queryByRole('button', { name: 'New trigger' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Run Review now' }));
    await waitFor(() => expect(view.getByText(refused.message).tagName).toBe('P'));
  });

  test('[TGLIST-BUS-U05] a new one opens the form at the end, and cancel closes it', () => {
    const { view } = list([], libraryOf().library);
    fireEvent.click(view.getByRole('button', { name: 'New trigger' }));
    expect(view.queryByText('No trigger yet.')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(view.getByRole('button', { name: 'New trigger' }).tagName).toBe('BUTTON');
  });

  test('[TGLIST-BUS-U06] from a server of before, turning the switch off goes to the triggers with no scope', async () => {
    const { armed, library } = libraryOf();
    const { view } = list([REVIEW], library);
    fireEvent.click(view.getByLabelText('On on this machine'));
    await waitFor(() => expect(armed).toStrictEqual([['/home/ana/loja', 'revisao', false]]));
  });
});
