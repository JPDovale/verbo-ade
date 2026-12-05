import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ProcessLine } from './process-line.primitive';

describe('ProcessLine', () => {
  test('[PRCLIN-BUS-U01] a process that can open is a named button with the open sign at its end', () => {
    const presses: string[] = [];
    const { container } = render(
      <ProcessLine label="testes · abrir ao lado" onPress={() => presses.push('open')}>
        <span>testes</span>
      </ProcessLine>,
    );
    const line = within(container).getByRole('button', { name: 'testes · abrir ao lado' });
    expect(line.textContent).toBe('testes');
    expect(line.querySelector('[data-icon="unfold"]')?.tagName).toBe('svg');
    fireEvent.click(line);
    expect(presses).toStrictEqual(['open']);
  });

  test('[PRCLIN-BUS-U02] a process that cannot open yet only shows, without the open sign', () => {
    const { container } = render(
      <ProcessLine label="testes · não começou">
        <span>testes</span>
      </ProcessLine>,
    );
    const line = within(container).getByRole('button', { name: 'testes · não começou' });
    expect(line.getAttribute('disabled')).toBe('');
    expect(line.querySelector('[data-icon="unfold"]')).toBe(null);
  });
});
