import { fireEvent, render, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
import { useRunOpener } from '../hooks/use-run-opener.hook';
import { EvalsComponent } from './evals.component';

const ROUND: Extract<ChatEvent, { type: 'evals' }> = {
  type: 'evals',
  at: '2026-11-28T09:00:00.000Z',
  round: 1,
  of: 3,
  results: [
    { name: 'Lint', passed: true, code: 0, output: '', error: null },
    { name: 'Tipos', passed: false, code: 2, output: 'a.ts(3): erro\n', error: null },
    { name: 'E2E', passed: false, code: null, output: '', error: 'Passou de 10 min e foi parado.' },
  ],
};

const SUITE: Extract<ChatEvent, { type: 'evals' }> = {
  ...ROUND,
  results: [
    { name: 'Lint', passed: true, code: 0, output: '', error: null },
    {
      name: 'Unitários',
      passed: true,
      code: 0,
      output: 'ok\n',
      error: null,
      run: { id: 't-t1', project: '/loja' },
    },
  ],
};

/** A rodada numa janela que sabe abrir os testes, anotando o que foi aberto. */
function Opening({
  event,
  opened,
}: {
  readonly event: Extract<ChatEvent, { type: 'evals' }>;
  readonly opened: string[];
}): ReactElement {
  const { Provider } = useRunOpener();
  return (
    <Provider
      value={(run) => opened.push(run === undefined ? 'testes' : `${run.project}#${run.id}`)}
    >
      <EvalsComponent event={event} />
    </Provider>
  );
}

describe('EvalsComponent (chats)', () => {
  test('[CHEVAL-BUS-U01] a round of evals in one card: the round, whether all passed and the bar, one part per eval, no line per eval', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<EvalsComponent event={ROUND} />);
    const view = within(container);
    expect(view.getByText('Evals · round 1 of 3').tagName).toBe('SPAN');
    expect(view.getByText('Some failed', { selector: 'span' }).className).toContain('text-danger');
    const bar = view.getByRole('img', { name: 'Some failed' });
    expect(bar.querySelectorAll('rect.fill-positive')).toHaveLength(1);
    expect(bar.querySelectorAll('rect.fill-danger')).toHaveLength(2);
    expect(container.textContent).not.toContain('Lint');
    expect(container.querySelector('button')).toBeNull();
  });

  test('[CHEVAL-BUS-U02] in Portuguese too', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<EvalsComponent event={{ ...ROUND, round: 2 }} />);
    expect(within(container).getByText('Evals · rodada 2 de 3').tagName).toBe('SPAN');
    document.documentElement.lang = 'en';
  });

  test('[CHEVAL-BUS-U03] pressed, it opens the run of the tests its suites ran in', () => {
    document.documentElement.lang = 'en';
    const opened: string[] = [];
    const { container } = render(<Opening event={SUITE} opened={opened} />);
    const card = within(container).getByRole('button');
    expect(card.textContent).toBe('Evals · round 1 of 3All passedSee the testsAll passed');
    fireEvent.click(card);
    expect(opened).toStrictEqual(['/loja#t-t1']);
  });

  test('[CHEVAL-BUS-U04] a round without a run (only scripts) opens the tests of the project', () => {
    const opened: string[] = [];
    const { container } = render(<Opening event={ROUND} opened={opened} />);
    fireEvent.click(within(container).getByRole('button'));
    expect(opened).toStrictEqual(['testes']);
  });
});
