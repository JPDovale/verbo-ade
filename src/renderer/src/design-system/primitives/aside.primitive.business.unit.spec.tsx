import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Aside } from './aside.primitive';

describe('Aside', () => {
  test('[ASIDE-BUS-U01] open, shows its title and content, and the button asks to fold it', () => {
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
    expect(section.className).toBe('flex w-96 max-w-1/2 shrink-0 flex-col border-l border-line');
    expect(section.textContent).toBe('Ambientesandbox');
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
      'scrollbar-none flex min-h-0 w-9 shrink-0 flex-col items-center gap-3 overflow-y-auto border-l border-line py-1.5',
    );
    expect(section.textContent).toBe('ponto');
    expect(within(container).getByRole('button', { name: 'Mostrar' }).tagName).toBe('BUTTON');
  });
});
