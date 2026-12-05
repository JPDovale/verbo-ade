import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { PullDetailsComponent } from './pull-details.component';

const details = {
  title: 'Corrige o login',
  state: 'open',
  draft: true,
  author: 'ana',
  head: 'verbo/login',
  base: 'main',
  additions: 1200,
  deletions: 34,
  changedFiles: 5,
  commits: 1,
  comments: 3,
  createdAt: '2026-11-29T12:00:00Z',
  checks: { passed: 4, failed: 1, pending: 2, skipped: 0 },
  review: 'changes-requested',
} as const;

describe('PullDetailsComponent', () => {
  test('[GITHUB-BUS-U01] shows the title, the branches, the lines added and removed, the checks and the review', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(<PullDetailsComponent state={{ status: 'ready', details }} />).container,
    );
    expect(view.getByText('Corrige o login').textContent).toBe('Corrige o login');
    expect(view.getByText('Draft · by ana · verbo/login → main').textContent).toBe(
      'Draft · by ana · verbo/login → main',
    );
    expect(view.getByText('+1,200').textContent).toBe('+1,200');
    expect(view.getByText('−34').textContent).toBe('−34');
    expect(view.getByText('5 files · 1 commit').textContent).toBe('5 files · 1 commit');
    expect(view.getByRole('img', { name: '1,200 lines added · 34 lines removed' }).tagName).toBe(
      'svg',
    );
    expect(view.getByText('4 passed · 1 failed · 2 running').textContent).toBe(
      '4 passed · 1 failed · 2 running',
    );
    expect(view.getByText('Changes requested', { selector: 'span' }).textContent).toBe(
      'Changes requested',
    );
    expect(view.getByText('3').textContent).toBe('3');
    expect(view.getByText('Comments').textContent).toBe('Comments');
  });

  test('[GITHUB-BUS-U02] without an account that can see the PR, says why', () => {
    document.documentElement.lang = 'pt';
    const why = 'Nenhuma conta do GitHub conectada tem acesso a este PR.';
    const view = within(
      render(<PullDetailsComponent state={{ status: 'failed', message: why }} />).container,
    );
    expect(view.getByText(why).textContent).toBe(why);
  });

  test('[GITHUB-BUS-U03] with no checks and no review, says so', () => {
    document.documentElement.lang = 'pt';
    const view = within(
      render(
        <PullDetailsComponent
          state={{
            status: 'ready',
            details: {
              ...details,
              draft: false,
              author: null,
              checks: { passed: 0, failed: 0, pending: 0, skipped: 2 },
              review: 'none',
            },
          }}
        />,
      ).container,
    );
    expect(view.getByText('verbo/login → main').textContent).toBe('verbo/login → main');
    expect(view.getByText('nenhum').textContent).toBe('nenhum');
    expect(view.getByText('Sem revisão').textContent).toBe('Sem revisão');
  });
});
