import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ToggleCard } from './toggle-card.primitive';

describe('ToggleCard', () => {
  test('[TOGCRD-BUS-U01] off, the whole line is a switch that is not checked, and pressing it asks to turn it on', () => {
    const asked: string[] = [];
    const { container } = render(
      <ToggleCard
        label="github"
        leading={<i>G</i>}
        on={false}
        onToggle={() => asked.push('toggle')}
      />,
    );
    const view = within(container);
    const toggle = view.getByRole('switch', { name: 'G github' });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    expect(asked).toStrictEqual(['toggle']);
  });

  test('[TOGCRD-BUS-U02] on, the card lights up and shows below what comes with it', () => {
    const { container } = render(
      <ToggleCard label="github" leading={<i>G</i>} on onToggle={() => {}}>
        <span>2 ferramentas</span>
      </ToggleCard>,
    );
    const view = within(container);
    expect(view.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect(container.firstElementChild?.className).toBe(
      'flex flex-col gap-2 rounded-xl border p-2 transition-colors border-line-strong bg-surface',
    );
    expect(view.getByText('2 ferramentas').tagName).toBe('SPAN');
  });
});
