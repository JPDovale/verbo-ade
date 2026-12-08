import { act, fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MasterDetail } from './master-detail.primitive';

/** Um ResizeObserver de mentira que conta, ao observar, a largura dada. */
function observing(width: number): void {
  class Fixed {
    private readonly report: () => void;
    public constructor(report: () => void) {
      this.report = report;
    }
    public observe(element: HTMLElement): void {
      Object.defineProperty(element, 'clientWidth', { configurable: true, value: width });
      this.report();
    }
    public disconnect(): void {}
  }
  vi.stubGlobal('ResizeObserver', Fixed);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MasterDetail', () => {
  test('[MDTL-BUS-U01] wide, the list and the detail side by side; nothing chosen, the fallback in its place', () => {
    observing(900);
    const { container, rerender, unmount } = render(
      <MasterDetail
        back={{ label: 'Voltar', onPress: () => {} }}
        fallback={<p>a mais nova</p>}
        master={<p>a lista</p>}
      />,
    );
    expect(container.textContent).toBe('a listaa mais nova');
    rerender(
      <MasterDetail
        back={{ label: 'Voltar', onPress: () => {} }}
        detail={<p>a escolhida</p>}
        fallback={<p>a mais nova</p>}
        master={<p>a lista</p>}
      />,
    );
    expect(container.textContent).toBe('a listaa escolhida');
    expect(container.firstElementChild?.className).toContain('grid-cols-');
    unmount();
  });

  test('[MDTL-BUS-U02] narrow, one at a time: the list, or the chosen detail with the button back to the list', () => {
    observing(400);
    const back: string[] = [];
    const { container, rerender, unmount } = render(
      <MasterDetail
        back={{ label: 'Voltar', onPress: () => back.push('voltar') }}
        fallback={<p>a mais nova</p>}
        master={<p>a lista</p>}
      />,
    );
    expect(container.textContent).toBe('a lista');
    act(() =>
      rerender(
        <MasterDetail
          back={{ label: 'Voltar', onPress: () => back.push('voltar') }}
          detail={<p>a escolhida</p>}
          master={<p>a lista</p>}
        />,
      ),
    );
    expect(container.textContent).toBe('Voltara escolhida');
    fireEvent.click(within(container).getByRole('button', { name: 'Voltar' }));
    expect(back).toStrictEqual(['voltar']);
    unmount();
  });
});
