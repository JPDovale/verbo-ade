import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { ChatEvent } from '../../../../../shared/schemas/chat.schema';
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

describe('EvalsComponent (chats)', () => {
  test('[CHEVAL-BUS-U01] a round of evals: the mark, each eval with the check or why it failed', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<EvalsComponent event={ROUND} />);
    expect(
      Array.from(container.firstElementChild?.children ?? []).map((part) => part.textContent),
    ).toStrictEqual([
      'Evals · round 1 of 3',
      'Lint',
      'Tiposexit code 2',
      'E2EPassou de 10 min e foi parado.',
    ]);
  });

  test('[CHEVAL-BUS-U02] the output of an eval opens under it, in Portuguese too', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<EvalsComponent event={{ ...ROUND, round: 2 }} />);
    const view = within(container);
    expect(view.getByText('Evals · rodada 2 de 3').tagName).not.toBe('');
    expect(container.querySelector('pre')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Tipos' }));
    expect(container.querySelector('pre')?.textContent).toBe('a.ts(3): erro\n');
    expect(view.getByText('código 2').tagName).toBe('SPAN');
    document.documentElement.lang = 'en';
  });
});
