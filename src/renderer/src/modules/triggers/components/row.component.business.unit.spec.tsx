import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Trigger } from '../../../../../shared/schemas/trigger.schema';
import { RowComponent } from './row.component';

const REVIEW: Trigger = {
  project: '/home/ana/loja',
  slug: 'revisao',
  name: 'Review',
  agent: 'vega',
  cron: '0 9 * * 1-5',
  timezone: 'America/Sao_Paulo',
  armed: true,
  next: '2026-12-04T12:00:00.000Z',
  running: false,
  runs: [],
};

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

/** A data com a hora como a interface em inglês a escreve. */
const shown = (iso: string): string =>
  new Intl.DateTimeFormat('en', { dateStyle: 'short', timeStyle: 'short' }).format(Date.parse(iso));

/** A linha do gatilho, anotando cada ação pedida. */
function row(trigger: Trigger, agent?: Agent) {
  document.documentElement.lang = 'en';
  const asked: string[] = [];
  const { container } = render(
    <RowComponent
      agent={agent}
      onArm={(on) => asked.push(`arm:${String(on)}`)}
      onEdit={() => asked.push('edit')}
      onFire={() => asked.push('fire')}
      onOpen={(chat) => asked.push(`open:${chat}`)}
      onRemove={() => asked.push('remove')}
      trigger={trigger}
    />,
  );
  return { asked, view: within(container), container };
}

describe('RowComponent (triggers)', () => {
  test('[TGROW-BUS-U01] shows the name, the schedule written out with the zone, and the next time', () => {
    const { view } = row(REVIEW);
    expect(view.getByText('Review').tagName).toBe('SPAN');
    expect(view.getByText('Weekdays at 9:00 · America/Sao_Paulo').tagName).toBe('SPAN');
    expect(view.getByText(`Next: ${shown('2026-12-04T12:00:00.000Z')}`).tagName).toBe('SPAN');
    expect(view.getByRole('switch', { name: 'On for you, on this machine' }).tagName).toBe(
      'BUTTON',
    );
  });

  test('[TGROW-BUS-U02] the actions: turning off, firing now, editing and removing', () => {
    const { view, asked } = row(REVIEW);
    fireEvent.click(view.getByLabelText('On for you, on this machine'));
    fireEvent.click(view.getByRole('button', { name: 'Run Review now' }));
    fireEvent.click(view.getByRole('button', { name: 'Edit Review' }));
    fireEvent.click(view.getByRole('button', { name: 'Remove Review' }));
    expect(asked).toStrictEqual(['arm:false', 'fire', 'edit', 'remove']);
  });

  test('[TGROW-BUS-U03] off for the person, it says so; running, it says so and cannot fire again', () => {
    const off = row({ ...REVIEW, armed: false });
    expect(off.view.getAllByText('Off for you').map((found) => found.tagName)).toStrictEqual([
      'SPAN',
    ]);
    const running = row({ ...REVIEW, running: true }, VEGA);
    expect(running.view.getByText('Running').tagName).toBe('SPAN');
    expect(
      running.view.getByRole('button', { name: 'Run Review now' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  test('[TGROW-BUS-U04] the last run says when, if it was late, and opens its chat', () => {
    const at = '2026-12-03T14:00:00.000Z';
    const { view, asked } = row({
      ...REVIEW,
      runs: [{ scheduled: at, at, late: true, manual: false, chat: '2026-12-03-t1' }],
    });
    expect(view.getByText(`Last: ${shown(at)} (late)`).tagName).toBe('SPAN');
    fireEvent.click(view.getByRole('button', { name: 'Open the chat' }));
    expect(asked).toStrictEqual(['open:2026-12-03-t1']);
  });

  test('[TGROW-BUS-U05] a run that did not start shows why, with no chat to open', () => {
    const at = '2026-12-03T14:00:00.000Z';
    const { view } = row({
      ...REVIEW,
      runs: [
        {
          scheduled: at,
          at,
          late: false,
          manual: true,
          chat: null,
          error: 'A execução anterior ainda está rodando.',
        },
      ],
    });
    expect(view.getByText(`Last: ${shown(at)} (by hand)`).tagName).toBe('SPAN');
    expect(view.getByText('A execução anterior ainda está rodando.').tagName).toBe('SPAN');
    expect(view.queryByRole('button', { name: 'Open the chat' })).toBe(null);
  });

  test('[TGROW-BUS-U06] a pull requests trigger says it watches the queue (and into which bases), and its last run names the pull request', () => {
    const pulls: Trigger = {
      project: '/home/ana/loja',
      slug: 'prs',
      name: 'PRs',
      agent: 'vega',
      on: 'pull-requests',
      reviewers: ['ana', 'bot'],
      armed: true,
      next: null,
      running: false,
      runs: [
        {
          scheduled: '2026-12-03T09:00:00.000Z',
          at: '2026-12-03T09:00:00.000Z',
          late: false,
          manual: false,
          chat: 'prs-chat',
          pull: {
            number: 12,
            title: 'Busca',
            url: 'https://github.com/ana/loja/pull/12',
            commit: 'abc',
          },
        },
      ],
    };
    const { view } = row(pulls);
    expect(view.getByText('Open pull requests, one at a time · ana, bot').tagName).toBe('SPAN');
    expect(view.getByText('Watching the pull requests').tagName).toBe('SPAN');
    expect(view.getByText('#12 Busca').tagName).toBe('SPAN');
    const into = row({ ...pulls, bases: ['features'] });
    expect(
      into.view.getByText('Open pull requests into features, one at a time · ana, bot').tagName,
    ).toBe('SPAN');
  });
});
