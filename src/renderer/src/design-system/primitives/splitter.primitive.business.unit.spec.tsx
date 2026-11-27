import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Splitter } from './splitter.primitive';

describe('Splitter', () => {
  test('[SPLITT-BUS-U01] is a named separator between two columns, that shows on hover', () => {
    const { container } = render(
      <Splitter label="Redimensionar" onResize={() => {}} orientation="vertical" />,
    );
    const splitter = within(container).getByRole('separator', { name: 'Redimensionar' });
    expect(splitter.getAttribute('aria-orientation')).toBe('vertical');
    expect(splitter.className).toBe(
      'm-0 shrink-0 self-stretch rounded-full border-0 transition-colors hover:bg-line active:bg-accent h-auto w-2 cursor-col-resize',
    );
  });

  test('[SPLITT-BUS-U02] between stacked windows, it lies down and drags up and down', () => {
    const { container } = render(
      <Splitter label="Redimensionar" onResize={() => {}} orientation="horizontal" />,
    );
    expect(container.querySelector('hr')?.className.endsWith('h-2 cursor-row-resize')).toBe(true);
  });

  test('[SPLITT-BUS-U03] tells nothing without a press, and nothing after letting go', () => {
    const moved: number[] = [];
    const { container } = render(
      <Splitter
        label="Redimensionar"
        onResize={(fraction) => moved.push(fraction)}
        orientation="vertical"
      />,
    );
    const splitter = container.querySelector('hr') ?? container;
    fireEvent.pointerMove(splitter, { clientX: 40 });
    fireEvent.pointerUp(splitter);
    fireEvent.pointerMove(splitter, { clientX: 80 });
    expect(moved).toStrictEqual([]);
  });
});
