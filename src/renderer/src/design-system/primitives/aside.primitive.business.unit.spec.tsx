import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Aside } from './aside.primitive';

describe('Aside', () => {
  test('[ASIDE-BUS-U01] open in a window with room, sits beside the content with its title and content, and the button asks to fold it', () => {
    const toggled: string[] = [];
    const { container } = render(
      <Aside
        label="Ambiente"
        marks={<span>ponto</span>}
        onToggle={() => toggled.push('toggle')}
        open
        hideLabel="Recolher"
        showLabel="Mostrar"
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
        hideLabel="Recolher"
        showLabel="Mostrar"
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

  test('[ASIDE-BUS-U03] in a narrow window it starts folded even when left open, and the button opens it floating over the content', () => {
    const toggled: string[] = [];
    const narrow = document.body.appendChild(document.createElement('div'));
    Object.defineProperty(narrow, 'clientWidth', { value: 800 });
    const { container } = render(
      <Aside
        hideLabel="Recolher"
        label="Ambiente"
        onToggle={() => toggled.push('toggle')}
        open
        showLabel="Mostrar"
      >
        <p>sandbox</p>
      </Aside>,
      { container: narrow },
    );
    const view = within(container);
    expect(view.queryByText('sandbox')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Mostrar' }));
    const card = view.getByText('sandbox').parentElement?.parentElement;
    expect([card?.className, card?.parentElement?.className]).toStrictEqual([
      'pointer-events-auto flex max-h-full min-h-0 flex-col rounded-xl border border-line bg-canvas',
      'pointer-events-none absolute inset-y-1.5 right-1.5 z-20 flex w-96 flex-col',
    ]);
    expect(toggled).toStrictEqual([]);
    fireEvent.click(view.getByRole('button', { name: 'Recolher' }));
    expect(toggled).toStrictEqual(['toggle']);
    narrow.remove();
  });

  test('[ASIDE-BUS-U04] folded, the marks drawn with the opener open the section from the strip', () => {
    const toggled: string[] = [];
    const { container } = render(
      <Aside
        label="Ambiente"
        onToggle={() => toggled.push('toggle')}
        open={false}
        hideLabel="Recolher"
        renderMarks={(open) => (
          <button onClick={open} type="button">
            atalho
          </button>
        )}
        showLabel="Mostrar"
      >
        <p>sandbox</p>
      </Aside>,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'atalho' }));
    expect(toggled).toStrictEqual(['toggle']);
  });
});
