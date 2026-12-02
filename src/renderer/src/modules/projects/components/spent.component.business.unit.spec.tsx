import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SpentComponent } from './spent.component';

const GB = 1024 ** 3;

/** As barras como o desenho as mostra: quanto de cada uma está aceso. */
function heightsOf(container: HTMLElement): (string | null | undefined)[] {
  return Array.from(container.querySelectorAll('svg')).map((bar) =>
    bar.children[1]?.getAttribute('height'),
  );
}

describe('SpentComponent', () => {
  test('[SPENT0-BUS-U01] the CPU bar is the share of the machine and the memory bar the share of its memory', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <SpentComponent spent={{ cpu: 4.5, memory: 8 * GB, total: 32 * GB }} />,
    );
    expect(heightsOf(container)).toStrictEqual(['8', '25']);
    expect(within(container).getByRole('button').getAttribute('aria-label')).toBe(
      'CPU 4,5% da máquina · memória 8,0 GB de 32,0 GB',
    );
  });

  test('[SPENT0-BUS-U02] the tip names each bar by its colour, with the numbers', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <SpentComponent spent={{ cpu: 62, memory: 512 * 1024 ** 2, total: 16 * GB }} />,
    );
    fireEvent.focus(within(container).getByRole('button'));
    expect(within(container).getByRole('tooltip').textContent).toBe(
      'ConsumoCPUCPU62% da máquinaMemóriaMemória512 MB de 16,0 GB',
    );
  });
});
