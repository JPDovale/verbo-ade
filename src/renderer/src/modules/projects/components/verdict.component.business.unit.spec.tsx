import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { VerdictComponent } from './verdict.component';

describe('VerdictComponent', () => {
  test('[VERDI-BUS-U01] a dot in the color of how the run is, saying it', () => {
    const { container } = render(<VerdictComponent label="unit: passou" status="passed" />);
    const dot = within(container).getByRole('img', { name: 'unit: passou' });
    expect(dot.getAttribute('class')).toBe('size-2 shrink-0 fill-current text-positive');
  });
});
