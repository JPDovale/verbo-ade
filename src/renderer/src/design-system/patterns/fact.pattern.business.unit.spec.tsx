import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Fact } from './fact.pattern';

describe('Fact', () => {
  test('[FACT-BUS-U01] puts the name on the left, muted, and the value against the right edge', () => {
    const { container } = render(<Fact label="Entrada">1.284</Fact>);
    const view = within(container);
    expect(view.getByText('Entrada').className).toBe('min-w-0 truncate text-xs text-muted');
    expect(view.getByText('1.284').className).toBe('min-w-0 truncate text-xs text-text');
    expect(container.firstElementChild?.textContent).toBe('Entrada1.284');
  });

  test('[FACT-BUS-U02] can carry a drawing before the name (the colour dot of a legend)', () => {
    const { container } = render(
      <Fact label="Saída" leading={<i>•</i>}>
        12
      </Fact>,
    );
    expect(container.firstElementChild?.firstElementChild?.textContent).toBe('•');
  });
});
