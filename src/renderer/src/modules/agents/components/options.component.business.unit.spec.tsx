import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { OptionsComponent } from './options.component';

const NAMES = { low: 'Baixo', high: 'Alto' };

describe('OptionsComponent', () => {
  test('[AGOPTC-BUS-U01] shows the name of the chosen option and of each one (the id when there is no name), and hands the chosen id over', () => {
    const chosen: string[] = [];
    const { container } = render(
      <OptionsComponent
        label="Esforço"
        names={NAMES}
        onChoose={(id) => chosen.push(id)}
        options={['low', 'high', 'turbo']}
        selected="high"
      />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Esforço' });
    expect(button.textContent).toBe('Alto');
    fireEvent.click(button);
    expect(view.getByRole('button', { name: 'turbo' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(view.getByRole('button', { name: 'Baixo' }));
    expect(chosen).toStrictEqual(['low']);
  });

  test('[AGOPTC-BUS-U02] as a field, the name is body text; as a chip, small and muted', () => {
    const field = render(
      <OptionsComponent
        label="A"
        names={NAMES}
        onChoose={() => {}}
        options={['low']}
        selected="low"
      />,
    );
    expect(within(field.container).getByText('Baixo').className).toBe(
      'min-w-0 truncate text-sm text-text',
    );
    field.unmount();
    const chip = render(
      <OptionsComponent
        label="A"
        names={NAMES}
        onChoose={() => {}}
        options={['low']}
        selected="low"
        variant="chip"
      />,
    );
    expect(within(chip.container).getByText('Baixo').className).toBe(
      'min-w-0 truncate text-xs text-muted',
    );
  });

  test('[AGOPTC-BUS-U03] a heading tells, at the top of the open list, what the choice is about', () => {
    const { container } = render(
      <OptionsComponent
        heading={{ title: 'Esforço', hint: 'Quanto ele pensa antes de agir.' }}
        label="Esforço"
        names={NAMES}
        onChoose={() => {}}
        options={['low', 'high']}
        selected="low"
        variant="chip"
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Esforço' }));
    expect(within(container).getByText('Quanto ele pensa antes de agir.').className).toBe(
      'text-xs text-faint',
    );
  });
});
