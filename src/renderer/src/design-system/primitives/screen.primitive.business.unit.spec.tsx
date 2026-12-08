import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Screen } from './screen.primitive';

describe('Screen', () => {
  test('[SCRN-BUS-U01] a framed screen of fixed height: the bar on top, wrapping, and what it shows below', () => {
    const { container, unmount } = render(
      <Screen bar={<span>Saída de e2e</span>}>
        <pre>boom</pre>
      </Screen>,
    );
    const screen = container.firstElementChild;
    expect(screen?.tagName).toBe('SECTION');
    expect(screen?.className).toContain('h-80');
    expect(screen?.className).toContain('min-w-0');
    expect(screen?.firstElementChild?.className).toContain('flex-wrap');
    expect(screen?.firstElementChild?.textContent).toBe('Saída de e2e');
    expect(screen?.lastElementChild?.textContent).toBe('boom');
    unmount();
  });

  test('[SCRN-BUS-U02] growing, it fills to the end of what holds it, from a least height', () => {
    const { container, unmount } = render(
      <Screen bar={<span>Saída</span>} grow>
        <pre>ok</pre>
      </Screen>,
    );
    const screen = container.firstElementChild;
    expect(screen?.className).toContain('flex-1');
    expect(screen?.className).toContain('min-h-72');
    expect(screen?.className).not.toContain('h-80');
    unmount();
  });
});
