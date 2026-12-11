import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Window } from './window.pattern';

describe('Window', () => {
  test('[WINDOW-BUS-U01] is a floating window: the header over the content, which scrolls', () => {
    const { container } = render(
      <Window header={<span>Vega</span>}>
        <p>conteúdo</p>
      </Window>,
    );
    const frame = container.firstElementChild;
    expect(frame?.children[0]?.outerHTML).toBe(
      '<header class="flex h-10 shrink-0 items-center gap-2.5 border-b border-line px-3" draggable="false"><span>Vega</span></header>',
    );
    expect(frame?.children[1]?.firstElementChild?.firstElementChild?.className).toBe(
      'scrollbar-stable min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-6',
    );
    expect(frame?.textContent).toBe('Vegaconteúdo');
  });

  test('[WINDOW-BUS-U02] centered, puts the content in the middle', () => {
    const { container } = render(
      <Window centered header={<span>Verbo ADE</span>}>
        <p>bem-vindo</p>
      </Window>,
    );
    expect(container.querySelector('main > div > div')?.className).toBe(
      'flex flex-1 flex-col items-center justify-center gap-5 py-5 motion-safe:not-in-data-frame:animate-enter',
    );
  });

  test('[WINDOW-BUS-U03] with moves, the header is the handle and drops land on the lit side', () => {
    const seen: string[] = [];
    const { container } = render(
      <Window
        header={<span>Vega</span>}
        moves={{
          onDragStart: () => seen.push('start'),
          onDragEnd: () => seen.push('end'),
          drop: 'left',
          onDragOver: (edge) => seen.push(`over:${edge}`),
          onDragLeave: () => seen.push('leave'),
          onDrop: (edge) => seen.push(`drop:${edge}`),
        }}
      >
        <p>conteúdo</p>
      </Window>,
    );
    const frame = container.firstElementChild ?? container;
    fireEvent.dragStart(container.querySelector('header') ?? container, {
      dataTransfer: { effectAllowed: '' },
    });
    fireEvent.dragOver(frame);
    fireEvent.drop(frame);
    expect(seen).toStrictEqual(['start', 'over:right', 'drop:right']);
    expect(
      container.querySelector('[aria-hidden]')?.className.endsWith('inset-y-0 left-0 w-1/2'),
    ).toBe(true);
  });

  test('[WINDOW-BUS-U04] filled, the content takes the whole window, with no reading column nor scroll', () => {
    const { container } = render(
      <Window fill header={<span>Navegador</span>}>
        <p>faixa</p>
        <p>página</p>
      </Window>,
    );
    const frame = container.firstElementChild;
    expect(frame?.children.length).toBe(3);
    expect(frame?.children[1]?.outerHTML).toBe('<p>faixa</p>');
    expect(container.querySelector('main')).toBe(null);
  });

  test('[WINDOW-BUS-U90] the content takes the whole width, centered or not; only a reading window (a chat) keeps to a column', () => {
    const plain = render(<Window header="a">x</Window>);
    const centered = render(
      <Window centered header="a">
        x
      </Window>,
    );
    const reading = render(
      <Window header="a" reading>
        x
      </Window>,
    );
    expect(plain.container.querySelector('main > div')?.className).toBe(
      'flex min-h-full w-full flex-col',
    );
    expect(centered.container.querySelector('main > div')?.className).toBe(
      'flex min-h-full w-full flex-col',
    );
    expect(reading.container.querySelector('main > div')?.className).toBe(
      'mx-auto max-w-3xl flex min-h-full w-full flex-col',
    );
  });

  test('[WINDOW-BUS-U05] an aside stands beside the content, and arriving later does not remount it', () => {
    const { container, rerender } = render(<Window header="a">x</Window>);
    const content = container.querySelector('main');
    rerender(
      <Window aside={<aside>lado</aside>} header="a">
        x
      </Window>,
    );
    expect(container.querySelector('main')).toBe(content);
    expect(content?.parentElement?.nextElementSibling?.outerHTML).toBe('<aside>lado</aside>');
  });

  test('[WINDOW-BUS-U06] with tabs, they sit above the header, and touching the window tells it is in use', () => {
    const touched: string[] = [];
    const { container } = render(
      <Window
        header="a"
        moves={{
          onDragStart: () => {},
          onDragEnd: () => {},
          drop: undefined,
          onDragOver: () => {},
          onDragLeave: () => {},
          onDrop: () => {},
          tabs: <nav>abas</nav>,
          onFocus: () => touched.push('focus'),
        }}
      >
        x
      </Window>,
    );
    const frame = container.firstElementChild ?? container;
    expect(frame.firstElementChild?.outerHTML).toBe('<nav>abas</nav>');
    expect(frame.children[1]?.tagName).toBe('HEADER');
    fireEvent.pointerDown(container.querySelector('main') ?? frame);
    expect(touched).toStrictEqual(['focus']);
  });
});
