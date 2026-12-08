import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Aside } from './aside.primitive';

describe('Aside', () => {
  test('[ASIDE-BUS-U01] open, floats over the content beside the strip with its title and content, and the button asks to fold it', () => {
    const toggled: string[] = [];
    const { container } = render(
      <Aside
        label="Ambiente"
        marks={<span>ponto</span>}
        onToggle={() => toggled.push('toggle')}
        open
        toggleLabel="Recolher"
      >
        <p>sandbox</p>
      </Aside>,
    );
    const section = within(container).getByRole('complementary', { name: 'Ambiente' });
    expect(section.className).toBe(
      'relative flex min-h-0 w-9 shrink-0 flex-col border-l border-line',
    );
    expect(section.textContent).toBe('pontoAmbientesandbox');
    const card = within(container).getByText('sandbox').parentElement?.parentElement;
    expect([card?.className, card?.parentElement?.className]).toStrictEqual([
      'pointer-events-auto relative flex max-h-full min-h-0 flex-col rounded-xl border border-line glass',
      'pointer-events-none absolute inset-y-1.5 right-1.5 z-20 flex w-96 flex-col',
    ]);
    fireEvent.click(within(container).getByRole('button', { name: 'Recolher' }));
    expect(toggled).toStrictEqual(['toggle']);
  });

  test('[ASIDE-BUS-U02] folded, is a narrow strip with the button and the marks, without the content', () => {
    const { container } = render(
      <Aside
        label="Ambiente"
        marks={<span>ponto</span>}
        onToggle={() => {}}
        open={false}
        toggleLabel="Mostrar"
      >
        <p>sandbox</p>
      </Aside>,
    );
    const section = within(container).getByRole('complementary', { name: 'Ambiente' });
    expect(section.className).toBe(
      'relative flex min-h-0 w-9 shrink-0 flex-col border-l border-line',
    );
    expect(section.textContent).toBe('ponto');
    expect(within(container).getByRole('button', { name: 'Mostrar' }).tagName).toBe('BUTTON');
  });
});
