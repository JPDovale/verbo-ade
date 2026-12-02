import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { PullView } from '../../../../../shared/schemas/metrics.schema';
import { PullComponent } from './pull.component';

const url = 'https://github.com/ana/loja/pull/7';
const details = {
  title: 'Corrige o login',
  state: 'open',
  draft: false,
  author: 'ana',
  head: 'verbo/login',
  base: 'main',
  additions: 120,
  deletions: 34,
  changedFiles: 5,
  commits: 2,
  comments: 3,
  createdAt: '2026-11-29T12:00:00Z',
  checks: { passed: 4, failed: 1, pending: 0, skipped: 0 },
  review: 'approved',
} as const;

/** O ícone que o PR mostra, num desfecho. */
function iconOf(verdict: PullView['verdict']): string | null | undefined {
  return render(<PullComponent pull={{ url, verdict, openedByAgent: true, events: [] }} />)
    .container.querySelector('a [data-icon]')
    ?.getAttribute('data-icon');
}

describe('PullComponent', () => {
  test('[PULL-BUS-U01] is one line with the number, the repository and the outcome, linking to the real PR', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(<PullComponent pull={{ url, verdict: 'reverted', openedByAgent: true, events: [] }} />)
        .container,
    );
    const link = view.getByRole('link', { name: 'Open pull request #7 on GitHub' });
    expect(link.getAttribute('href')).toBe(url);
    expect(link.getAttribute('title')).toBe(null);
    expect(view.getByText('#7').textContent).toBe('#7');
    expect(view.getByText('ana/loja').textContent).toBe('ana/loja');
    expect(view.getByText('Reverted', { selector: 'span' }).textContent).toBe('Reverted');
    expect(view.queryByRole('tooltip')).toBe(null);
  });

  test('[PULL-BUS-U02] hovering (or focusing) shows who opened it, the human interactions and what GitHub says', async () => {
    document.documentElement.lang = 'pt';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(details)));
    const view = within(
      render(
        <PullComponent
          pull={{
            url,
            verdict: 'open',
            openedByAgent: true,
            humanInteractionsBeforeOpen: { messages: 1, answers: 2 },
            events: [],
          }}
        />,
      ).container,
    );
    fireEvent.focus(view.getByRole('link', { name: 'Abrir pull request #7 no GitHub' }));
    expect(view.queryByRole('tooltip')).toBe(null);
    const card = within(await view.findByRole('tooltip'));
    expect(card.getByText('ana/loja #7').textContent).toBe('ana/loja #7');
    expect(card.getByText('Aberto pelo agente').textContent).toBe('Aberto pelo agente');
    expect(card.getByText('3 · 1 mensagem, 2 respostas').textContent).toBe(
      '3 · 1 mensagem, 2 respostas',
    );
    expect(card.getByText('Clique para abrir no GitHub').textContent).toBe(
      'Clique para abrir no GitHub',
    );
    expect(card.getByText('Corrige o login').textContent).toBe('Corrige o login');
    expect(card.getByText('+120').textContent).toBe('+120');
  });

  test('[PULL-BUS-U03] the details list what happened to the PR and how long it stays under observation', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(details)));
    const merged = {
      version: 1,
      pullRequest: url,
      at: '2026-11-29T12:00:00Z',
      kind: 'merged',
      evidence: url,
    } as const;
    const observed = { ...merged, kind: 'observed', at: '2026-11-30T12:00:00Z' } as const;
    const view = within(
      render(
        <PullComponent
          pull={{ url, verdict: 'observing', openedByAgent: false, events: [merged, observed] }}
        />,
      ).container,
    );
    fireEvent.focus(view.getByRole('link'));
    const card = within(await view.findByRole('tooltip'));
    expect(card.getByText('PR that already existed').textContent).toBe('PR that already existed');
    expect(card.getByText('unmeasured').textContent).toBe('unmeasured');
    expect(card.getByText('Merged').textContent).toBe('Merged');
    expect(card.queryByText('Checked')).toBe(null);
    expect(
      card.getByText(/^Observing until /).textContent?.startsWith('Observing until 12/6/26'),
    ).toBe(true);
    fireEvent.blur(view.getByRole('link'));
    expect(view.queryByRole('tooltip')).toBe(null);
  });

  test('[PULL-BUS-U04] compact, it is only the icon, named for those who cannot see it', () => {
    document.documentElement.lang = 'en';
    const view = within(
      render(
        <PullComponent compact pull={{ url, verdict: 'open', openedByAgent: true, events: [] }} />,
      ).container,
    );
    const link = view.getByRole('link', { name: 'Open pull request #7 on GitHub' });
    expect(link.textContent).toBe('');
    expect(link.getAttribute('href')).toBe(url);
  });

  test('[PULL-BUS-U05] the icon tells the outcome: open, merged (also while observed, reverted or fixed) or closed unmerged', () => {
    document.documentElement.lang = 'en';
    const verdicts: PullView['verdict'][] = ['open', 'observing', 'accepted', 'reverted', 'closed'];
    expect(verdicts.map(iconOf)).toStrictEqual([
      'pull',
      'merged',
      'merged',
      'merged',
      'closedPull',
    ]);
  });
});
