import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Window } from './window.pattern';

describe('Window', () => {
  test('[WINDOW-BUS-U01] is a floating frame: the header over the content, which scrolls', () => {
    const { container } = render(
      <Window header={<span>Vega</span>}>
        <p>conteúdo</p>
      </Window>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-canvas">' +
        '<header class="flex h-12 shrink-0 items-center gap-3 border-b border-line px-6"><span>Vega</span></header>' +
        '<main class="min-w-0 flex-1 overflow-y-auto px-8 py-6"><div class="mx-auto flex max-w-2xl flex-col gap-5"><p>conteúdo</p></div></main>' +
        '</div>',
    );
  });

  test('[WINDOW-BUS-U02] a footer stays below the content, out of what scrolls', () => {
    const { container } = render(
      <Window footer={<span>caixa</span>} header={<span>Chat</span>}>
        <p>mensagens</p>
      </Window>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-canvas">' +
        '<header class="flex h-12 shrink-0 items-center gap-3 border-b border-line px-6"><span>Chat</span></header>' +
        '<main class="min-w-0 flex-1 overflow-y-auto px-8 py-6"><div class="mx-auto flex max-w-2xl flex-col gap-5"><p>mensagens</p></div></main>' +
        '<footer class="shrink-0 border-t border-line px-8 py-3"><div class="mx-auto flex max-w-2xl flex-col gap-2"><span>caixa</span></div></footer>' +
        '</div>',
    );
  });
});
