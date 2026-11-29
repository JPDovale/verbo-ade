import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { FrameComponent } from './frame.component';

describe('FrameComponent', () => {
  test('[CFRAME-BUS-U01] a section with its actions, tabs and screens, which maximizes and hides', () => {
    document.documentElement.lang = 'en';
    localStorage.clear();
    const hidden: string[] = [];
    const { container } = render(
      <FrameComponent
        actions={<button type="button">Dividir</button>}
        label="Testes"
        onHide={() => hidden.push('hide')}
        tabs={<nav>abas</nav>}
      >
        tela
      </FrameComponent>,
    );
    const view = within(container);
    const section = view.getByRole('region', { name: 'Testes' });
    expect(section.textContent).toBe('TestesDividirabastela');
    expect(view.getByRole('separator', { name: 'Resize the terminal' }).tagName).toBe('HR');
    fireEvent.click(view.getByRole('button', { name: 'Maximize the terminal' }));
    expect([section.className, view.queryByRole('separator')]).toStrictEqual([
      'flex flex-col absolute inset-0 z-20 bg-canvas',
      null,
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Hide the terminal' }));
    expect(hidden).toStrictEqual(['hide']);
  });
});
