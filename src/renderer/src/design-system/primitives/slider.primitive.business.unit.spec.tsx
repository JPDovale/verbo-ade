import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Slider } from './slider.primitive';

describe('Slider', () => {
  test('[SLIDER-BUS-U01] shows the level, and each step of the drag is shown before it is kept', () => {
    const shown: number[] = [];
    const kept: number[] = [];
    const { container } = render(
      <Slider
        label="Transparência"
        onChange={(value) => shown.push(value)}
        onCommit={(value) => kept.push(value)}
        value={55}
      />,
    );
    const range = within(container).getByRole('slider', { name: 'Transparência' });
    expect(range instanceof HTMLInputElement && range.value).toBe('55');
    expect(within(container).getByText('55%').tagName).toBe('SPAN');
    fireEvent.change(range, { target: { value: '70' } });
    expect(shown).toStrictEqual([70]);
    expect(kept).toStrictEqual([]);
  });

  test('[SLIDER-BUS-U02] letting go of the control (or of the key) keeps the level', () => {
    const kept: number[] = [];
    const { container } = render(
      <Slider
        label="Desfoque"
        onChange={() => {}}
        onCommit={(value) => kept.push(value)}
        value={30}
      />,
    );
    const range = within(container).getByRole('slider', { name: 'Desfoque' });
    fireEvent.pointerUp(range);
    fireEvent.keyUp(range, { key: 'ArrowRight' });
    expect(kept).toStrictEqual([30, 30]);
  });

  test('[SLIDER-BUS-U03] disabled, the control is faded and does not move', () => {
    const { container } = render(
      <Slider disabled label="Desfoque" onChange={() => {}} onCommit={() => {}} value={0} />,
    );
    const range = within(container).getByRole('slider', { name: 'Desfoque' });
    expect(range instanceof HTMLInputElement && range.disabled).toBe(true);
    expect(range.parentElement?.className.includes('opacity-40')).toBe(true);
  });
});
