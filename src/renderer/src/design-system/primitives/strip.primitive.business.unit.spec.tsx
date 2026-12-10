import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Strip } from './strip.primitive';

describe('Strip', () => {
  test('[STRIP-BUS-U01] the tabs are a row that scrolls sideways', () => {
    const { container } = render(
      <Strip variant="tabs">
        <span>b1</span>
      </Strip>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex items-center shrink-0 gap-1 overflow-x-auto px-2 pt-1.5"><span>b1</span></div>',
    );
  });

  test('[STRIP-BUS-U02] the tools are a row with the line below, before the content', () => {
    const { container } = render(<Strip variant="tools">voltar</Strip>);
    expect(container.firstElementChild?.className).toBe(
      'flex items-center shrink-0 gap-1 border-b border-line px-2 py-1.5',
    );
    expect(container.textContent).toBe('voltar');
  });

  test('[STRIP-BUS-U03] the controls of a screen sit inside the frame, without a line, aligned with the content', () => {
    const { container } = render(<Strip variant="frame">salvar</Strip>);
    expect(container.firstElementChild?.className).toBe(
      'flex items-center shrink-0 gap-2 px-6 pt-5',
    );
    expect(container.textContent).toBe('salvar');
  });

  test('[STRIP-BUS-U04] the context tabs in the title bar are a named row out of the area that drags the window', () => {
    const { container } = render(
      <Strip label="Contexts" variant="title">
        Pessoal
      </Strip>,
    );
    expect(container.innerHTML).toBe(
      '<div aria-label="Contexts" class="flex items-center no-drag scrollbar-none min-w-0 gap-1 overflow-x-auto" role="group">Pessoal</div>',
    );
  });

  test('[STRIP-BUS-U05] what goes on in the status bar is a row that gives way to the rest of the bar and, when not even its items fit, cuts at its end', () => {
    const { container } = render(<Strip variant="status">Testes</Strip>);
    expect(container.innerHTML).toBe(
      '<div class="flex items-center scrollbar-none min-w-0 gap-1 overflow-x-auto">Testes</div>',
    );
  });
});
