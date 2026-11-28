import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Github } from '../hooks/use-github.hook';
import { GithubComponent } from './github.component';

/** As contas do GitHub no estado dado, anotando cada ação pedida pelo cartão. */
function githubOf(state: Github['state']) {
  const actions: unknown[] = [];
  const github: Github = {
    state,
    flow: { step: 'closed' },
    connect: () => actions.push(['connect']),
    close: () => actions.push(['close']),
    remove: (id) => {
      actions.push(['remove', id]);
      return Promise.resolve();
    },
  };
  return { github, actions };
}

/** As linhas do cartão, pelo texto. */
function rowsOf(container: HTMLElement): (string | null)[] {
  return Array.from(container.firstElementChild?.children ?? []).map((row) => row.textContent);
}

describe('GithubComponent', () => {
  test('[GHCOMP-BUS-U01] with no account, the mark, the connect button and what the account is for', () => {
    document.documentElement.lang = 'en';
    const { github, actions } = githubOf({ status: 'ready', accounts: [] });
    const { container } = render(<GithubComponent github={github} />);
    expect(rowsOf(container)).toStrictEqual([
      'GitHubConnect',
      'The account the agents use for pull requests, checks and issues.',
    ]);
    expect(within(container).getByRole('img').getAttribute('aria-label')).toBe('GitHub');
    fireEvent.click(within(container).getByRole('button', { name: 'Connect' }));
    expect(actions).toStrictEqual([['connect']]);
  });

  test('[GHCOMP-BUS-U02] each account is a row by its login, with remove; another one connects by the +', () => {
    document.documentElement.lang = 'en';
    const { github, actions } = githubOf({
      status: 'ready',
      accounts: [
        { id: 'github-t7', login: 'ana' },
        { id: 'github-t8', login: 'bia' },
      ],
    });
    const { container } = render(<GithubComponent github={github} />);
    const view = within(container);
    expect(rowsOf(container)).toStrictEqual(['GitHub', 'Connectedana', 'Connectedbia']);
    fireEvent.click(view.getByRole('button', { name: 'Connect another account' }));
    const [, second] = view.getAllByRole('button', { name: 'Remove' });
    fireEvent.click(second ?? container);
    expect(actions).toStrictEqual([['connect'], ['remove', 'github-t8']]);
  });

  test('[GHCOMP-BUS-U03] a list that failed says why, in place of the hint', () => {
    document.documentElement.lang = 'pt';
    const { github } = githubOf({
      status: 'failed',
      error: { code: 'invalid-github', message: 'github.yaml: quebrado' },
    });
    const { container } = render(<GithubComponent github={github} />);
    expect(rowsOf(container)).toStrictEqual(['GitHubConectar', 'github.yaml: quebrado']);
    document.documentElement.lang = 'en';
  });
});
