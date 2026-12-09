import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { PullComponent } from './pull.component';

afterEach(cleanup);

const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Login com e-mail',
    state: 'open',
    draft: false,
    author: 'ana',
    head: 'verbo/login',
    base: 'main',
    additions: 1200,
    deletions: 30,
    changedFiles: 1,
    commits: 3,
    comments: 2,
    createdAt: '2026-12-01T10:00:00.000Z',
    checks: { passed: 3, failed: 1, pending: 0, skipped: 0 },
    review: 'changes-requested',
  },
};

/** O que o cartão escreve (os textos, sem os nomes dos pontos de cor). */
function textsOf(container: HTMLElement): string[] {
  return [...container.querySelectorAll('span, p')]
    .filter((node) => node.children.length === 0)
    .map((node) => node.textContent ?? '');
}

/** O nome e a cor de cada ponto, na ordem. */
function dotsOf(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('svg[role="img"]')]
    .filter((dot) => dot.querySelector('circle'))
    .map((dot) => `${dot.getAttribute('aria-label') ?? ''} ${dot.getAttribute('class') ?? ''}`);
}

describe('PullComponent', () => {
  test('[PULL-BUS-U01] the PR of the chat, compact: the link that opens it, its state, title, size, checks and review', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<PullComponent pull={PULL} />);
    const view = within(container);
    const link = view.getByRole('link', { name: 'Open pull request #7' });
    expect([link.getAttribute('href'), link.getAttribute('target')]).toStrictEqual([
      PULL.url,
      '_blank',
    ]);
    expect(textsOf(container)).toStrictEqual([
      'Pull request',
      '#7',
      'ana/loja',
      'Open',
      'Login com e-mail',
      'by ana · verbo/login → main',
      '+1,200',
      '−30',
      '1 file',
      '3 passed · 1 failed',
      'Changes requested',
    ]);
    expect(dotsOf(container)).toStrictEqual([
      'Open size-2 shrink-0 fill-current text-positive',
      '1,200 lines added size-2 shrink-0 fill-current text-positive',
      '30 lines removed size-2 shrink-0 fill-current text-danger',
      'Checks: 3 passed · 1 failed size-2 shrink-0 fill-current text-danger',
      'Changes requested size-2 shrink-0 fill-current text-danger',
    ]);
  });

  test('[PULL-BUS-U02] in Portuguese, a merged PR with no checks and no review, opened by nobody known', () => {
    document.documentElement.lang = 'pt';
    const merged: ChatPull = {
      ...PULL,
      details: {
        ...PULL.details,
        state: 'merged',
        author: null,
        checks: { passed: 0, failed: 0, pending: 0, skipped: 2 },
        review: 'none',
      },
    };
    const { container } = render(<PullComponent pull={merged} />);
    const view = within(container);
    expect(view.getByRole('link', { name: 'Abrir pull request #7' }).tagName).toBe('A');
    expect(
      ['Mergeado', 'verbo/login → main', 'Sem checks', 'Sem revisão'].map(
        (text) => view.getByText(text, { selector: 'span, p' }).textContent,
      ),
    ).toStrictEqual(['Mergeado', 'verbo/login → main', 'Sem checks', 'Sem revisão']);
    document.documentElement.lang = 'en';
  });

  test('[PULL-BUS-U03] compact, only the icon of its state, which opens it; going over it shows the same card', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<PullComponent compact pull={PULL} />);
    const view = within(container);
    const link = view.getByRole('link', { name: 'Open pull request #7' });
    expect([link.getAttribute('href'), link.textContent]).toStrictEqual([PULL.url, '']);
    expect(view.queryByText('Login com e-mail')).toBe(null);
    fireEvent.focus(link);
    expect((await within(document.body).findByText('Login com e-mail')).tagName).toBe('P');
  });
});
