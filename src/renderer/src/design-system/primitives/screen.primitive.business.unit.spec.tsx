import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Screen } from './screen.primitive';

describe('Screen', () => {
  test('[SCREEN-BUS-U01] a framed screen of fixed height: the bar on top, wrapping, and what it shows below', () => {
    const { container, unmount } = render(
      <Screen bar={<span>Saída de e2e</span>}>
        <pre>boom</pre>
      </Screen>,
    );
    const screen = container.firstElementChild ?? container;
    // A barra em cima e o que a tela mostra embaixo.
    const [bar, body] = Array.from(screen.children);
    expect(screen.tagName).toBe('SECTION');
    expect(screen.className).toBe(
      'flex min-w-0 flex-col overflow-hidden rounded-lg border border-line h-80',
    );
    expect(body?.className).toBe('flex min-h-0 min-w-0 flex-1 flex-col');
    expect(bar?.className).toBe(
      'flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-3 py-1 text-xs text-muted',
    );
    expect(bar?.textContent).toBe('Saída de e2e');
    expect(body?.textContent).toBe('boom');
    unmount();
  });

  test('[SCREEN-BUS-U02] growing, it fills to the end of what holds it, from a least height', () => {
    const { container, unmount } = render(
      <Screen bar={<span>Saída</span>} grow>
        <pre>ok</pre>
      </Screen>,
    );
    const screen = container.firstElementChild ?? container;
    const [bar, body] = Array.from(screen.children);
    expect(screen.className).toBe(
      'flex min-w-0 flex-col overflow-hidden rounded-lg border border-line min-h-72 flex-1',
    );
    expect(bar?.textContent).toBe('Saída');
    expect(body?.textContent).toBe('ok');
    unmount();
  });
});
