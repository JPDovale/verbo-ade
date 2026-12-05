import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { CodeHostConnection } from '../hooks/use-code-host.hook';
import { CodeHostComponent } from './code-host.component';

/** A hospedagem como o adapter do GitHub a declara. */
const GITHUB = { id: 'github', label: 'GitHub', mcp: null };

/** As contas da hospedagem no estado dado, anotando cada ação pedida pelo cartão. */
function githubOf(state: CodeHostConnection['state']) {
  const actions: unknown[] = [];
  const github: CodeHostConnection = {
    host: GITHUB,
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

describe('CodeHostComponent', () => {
  test('[GHCOMP-BUS-U01] with no account, the mark, the connect button and what the account is for', () => {
    document.documentElement.lang = 'en';
    const { github, actions } = githubOf({ status: 'ready', accounts: [] });
    const { container } = render(<CodeHostComponent connection={github} />);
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
    const { container } = render(<CodeHostComponent connection={github} />);
    const view = within(container);
    expect(rowsOf(container)).toStrictEqual(['GitHub', 'Connectedana', 'Connectedbia']);
    fireEvent.click(view.getByRole('button', { name: 'Connect another account' }));
    const [, second] = view.getAllByRole('button', { name: 'Remove' });
    fireEvent.click(second ?? container);
    expect(actions).toStrictEqual([['connect'], ['remove', 'github-t8']]);
  });

  test('[GHCOMP-BUS-U04] until the server says which code host it is, the card is not there', () => {
    const { github } = githubOf({ status: 'ready', accounts: [] });
    const { container } = render(<CodeHostComponent connection={{ ...github, host: null }} />);
    expect(container.innerHTML).toBe('');
  });

  test('[GHCOMP-BUS-U03] a list that failed says why, in place of the hint', () => {
    document.documentElement.lang = 'pt';
    const { github } = githubOf({
      status: 'failed',
      error: { code: 'invalid-github', message: 'github.yaml: quebrado' },
    });
    const { container } = render(<CodeHostComponent connection={github} />);
    expect(rowsOf(container)).toStrictEqual(['GitHubConectar', 'github.yaml: quebrado']);
    document.documentElement.lang = 'en';
  });
});
