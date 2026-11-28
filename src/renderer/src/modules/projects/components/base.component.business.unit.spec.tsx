import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Branches } from '../hooks/use-branches.hook';
import { BaseComponent } from './base.component';

/** Uma escolha que sempre dá certo. */
const nothing: { answer: AppError | undefined } = { answer: undefined };

/** Branches prontas, com a base dada, anotando cada escolha e respondendo `main.answer`. */
function readyBranches(base: string | undefined, main: { answer: AppError | undefined }) {
  const chosen: (string | null)[] = [];
  const branches: Branches = {
    state: {
      status: 'ready',
      branches: ['main', 'dev', 'origin/main'],
      current: 'main',
      base: null,
    },
    base,
    choose: (branch) => {
      chosen.push(branch);
      return Promise.resolve(main.answer);
    },
  };
  return { branches, chosen };
}

/** As opções abertas do seletor: o texto e se está marcada. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((button) => ({
    text: button.textContent,
    pressed: button.getAttribute('aria-pressed'),
  }));
}

describe('BaseComponent', () => {
  test('[BASE-BUS-U01] shows the base on a selector that lists the branches of the repository, with what the base is for', () => {
    document.documentElement.lang = 'en';
    const { branches } = readyBranches('main', { answer: undefined });
    const { container } = render(<BaseComponent branches={branches} />);
    const view = within(container);
    expect(container.textContent).toBe('Base branchmain');
    fireEvent.click(view.getByRole('button', { name: 'Base branch' }));
    expect(optionsOf(container)).toStrictEqual([
      { text: 'main', pressed: 'true' },
      { text: 'dev', pressed: 'false' },
      { text: 'origin/main', pressed: 'false' },
    ]);
    expect(
      view.getByText(
        'Where new sandboxes start from. Saved in .verbo/verbo.yaml, for the whole team.',
      ),
    ).toBeInstanceOf(HTMLElement);
  });

  test('[BASE-BUS-U02] choosing a branch saves it as the base; a refusal shows why, until a choice goes', async () => {
    const main: { answer: AppError | undefined } = {
      answer: { code: 'unknown-branch', message: 'A branch dev sumiu.' },
    };
    const { branches, chosen } = readyBranches('main', main);
    const { container } = render(<BaseComponent branches={branches} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Base branch' }));
    fireEvent.click(view.getByText('dev'));
    expect(await view.findByText('A branch dev sumiu.')).toBeInstanceOf(HTMLElement);
    main.answer = undefined;
    fireEvent.click(view.getByRole('button', { name: 'Base branch' }));
    fireEvent.click(view.getByText('origin/main'));
    await waitFor(() => expect(view.queryByText('A branch dev sumiu.')).toBe(null));
    expect(chosen).toStrictEqual(['dev', 'origin/main']);
  });

  test('[BASE-BUS-U03] while loading, or with no base at all, the selector shows a dash and lists nothing', () => {
    const loading: Branches = {
      state: { status: 'loading' },
      base: undefined,
      choose: () => Promise.resolve(nothing.answer),
    };
    const { container } = render(<BaseComponent branches={loading} />);
    expect(container.textContent).toBe('Base branch—');
    fireEvent.click(within(container).getByRole('button', { name: 'Base branch' }));
    expect(optionsOf(container)).toStrictEqual([]);
  });

  test('[BASE-BUS-U04] branches that do not come say so, with no selector', () => {
    const failed: Branches = {
      state: { status: 'failed', error: { code: 'not-a-repository', message: 'x' } },
      base: undefined,
      choose: () => Promise.resolve(nothing.answer),
    };
    const { container } = render(<BaseComponent branches={failed} />);
    expect(container.textContent).toBe('Could not read the branches.');
    expect(within(container).queryByRole('button')).toBe(null);
  });
});
