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

/** A rodada numa janela que sabe abrir as execuções, anotando o que foi aberto. */
function Opening({
  event,
  opened,
}: {
  readonly event: Extract<ChatEvent, { type: 'evals' }>;
  readonly opened: string[];
}): ReactElement {
  const { Provider } = useRunOpener();
  return (
    <Provider value={(run, project) => opened.push(`${project}#${run}`)}>
      <EvalsComponent event={event} />
    </Provider>
  );
}

describe('EvalsComponent (chats)', () => {
  test('[CHEVAL-BUS-U01] a round of evals in a card: the round, whether all passed and the bar, then each eval with its badge and what it is or why it failed', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<EvalsComponent event={ROUND} />);
    const [head, ...lines] = Array.from(container.firstElementChild?.children ?? []);
    expect(within(head as HTMLElement).getByText('Evals · round 1 of 3').tagName).toBe('SPAN');
    expect(
      within(head as HTMLElement).getByText('Some failed', { selector: 'span' }).className,
    ).toContain('text-danger');
    expect(within(head as HTMLElement).getByRole('img', { name: 'Some failed' })).toBeTruthy();
    expect(lines.map((line) => line.textContent)).toStrictEqual([
      'LintScript',
      'Tiposexit code 2Show output',
      'E2EPassou de 10 min e foi parado.',
    ]);
  });

  test('[CHEVAL-BUS-U02] the output of a script opens under it, in Portuguese too', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<EvalsComponent event={{ ...ROUND, round: 2 }} />);
    const view = within(container);
    expect(view.getByText('Evals · rodada 2 de 3').tagName).toBe('SPAN');
    expect(container.querySelector('pre')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: /Tipos/ }));
    expect(container.querySelector('pre')?.textContent).toBe('a.ts(3): erro\n');
    expect(view.getByText('código 2').tagName).toBe('SPAN');
    expect(view.getByRole('button', { name: /Tipos/ }).textContent).toBe(
      'Tiposcódigo 2Esconder a saída',
    );
    document.documentElement.lang = 'en';
  });

  test('[CHEVAL-BUS-U03] a suite opens, in a window beside, the run of the tests it ran in', () => {
    document.documentElement.lang = 'en';
    const opened: string[] = [];
    const { container } = render(<Opening event={SUITE} opened={opened} />);
    const view = within(container);
    expect(view.getByText('All passed', { selector: 'span' }).className).toContain('text-positive');
    const line = view.getByRole('button', { name: /Unitários/ });
    expect(line.textContent).toBe('UnitáriosTest suiteOpen the run');
    fireEvent.click(line);
    expect(opened).toStrictEqual(['/loja#t-t1']);
    expect(container.querySelector('pre')).toBeNull();
  });

  test('[CHEVAL-BUS-U04] where no window says how to open a run, a suite shows its output in place', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<EvalsComponent event={SUITE} />);
    fireEvent.click(within(container).getByRole('button', { name: /Unitários/ }));
    expect(container.querySelector('pre')?.textContent).toBe('ok\n');
  });
});
