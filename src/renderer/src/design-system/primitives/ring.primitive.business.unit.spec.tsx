import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Ring } from './ring.primitive';

describe('Ring', () => {
  test('[RINGPR-BUS-U01] fills the arc as much as the value, named by the label', () => {
    const { container } = render(<Ring label="Contexto: 30%" value={0.3} />);
    const ring = within(container).getByRole('img', { name: 'Contexto: 30%' });
    expect(ring.parentElement?.getAttribute('title')).toBe('Contexto: 30%');
    expect(ring.children[1]?.getAttribute('stroke-dasharray')).toBe('30 100');
    expect(ring.children[1]?.getAttribute('class')).toBe('fill-none stroke-accent');
  });

  test('[RINGPR-BUS-U02] past 85% the arc is in the danger colour; without a value, only the rim', () => {
    const full = render(<Ring label="cheio" value={0.9} />);
    expect(full.container.querySelectorAll('circle')[1]?.getAttribute('class')).toBe(
      'fill-none stroke-danger',
    );
    full.unmount();
    const { container } = render(<Ring label="sem limite" value={undefined} />);
    expect(container.querySelectorAll('circle')[1]?.getAttribute('stroke-dasharray')).toBe('0 100');
  });
});
