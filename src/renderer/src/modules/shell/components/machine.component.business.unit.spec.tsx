import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MachineUsage } from '../../../../../shared/schemas/machine.schema';
import { MachineComponent } from './machine.component';

const GB = 1024 ** 3;
const calm: MachineUsage = { cpu: 25.4, cores: 8, memory: { used: 12 * GB, total: 32 * GB } };
const loaded: MachineUsage = { cpu: 96, cores: 1, memory: { used: 26 * GB, total: 32 * GB } };

/** As cores das barrinhas do botão, na ordem (a CPU, depois a memória). */
function tonesOf(button: HTMLElement): (string | null)[] {
  return Array.from(button.querySelectorAll('rect:last-child')).map((bar) =>
    bar.getAttribute('class'),
  );
}

describe('MachineComponent', () => {
  test('[SHMCHC-BUS-U01] nothing before the first reading', () => {
    const { container } = render(<MachineComponent usage={null} />);
    expect(container.innerHTML).toBe('');
  });

  test('[SHMCHC-BUS-U02] one compact button: the CPU in percent and the memory used and total, each with a bar in the colour of its state', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<MachineComponent usage={calm} />);
    const button = within(container).getByRole('button', { name: 'Machine usage' });
    expect(button.textContent).toBe('CPU25%RAM12.0/32.0 GB');
    expect(tonesOf(button)).toStrictEqual(['fill-positive', 'fill-positive']);
    expect(within(button).getByText('25%').className).toBe(
      'min-w-0 truncate text-xs text-muted tabular-nums',
    );
    expect(within(button).getByText('CPU').className).toBe('min-w-0 truncate text-xs text-faint');
  });

  test('[SHMCHC-BUS-U03] a machine almost full turns red, and a tight one amber', () => {
    const { container } = render(<MachineComponent usage={loaded} />);
    const button = within(container).getByRole('button', { name: 'Machine usage' });
    expect(tonesOf(button)).toStrictEqual(['fill-danger', 'fill-accent']);
  });

  test('[SHMCHC-BUS-U04] opened, the details: the CPU with the cores, and the memory in percent with used and total', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<MachineComponent usage={loaded} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Uso da máquina' }));
    expect(view.getByText('Memória').tagName).toBe('SPAN');
    expect(view.getByText('1 núcleo').className).toBe('text-xs text-faint');
    expect(view.getByText('81%').className).toBe(
      'min-w-0 truncate text-xs text-muted tabular-nums',
    );
    expect(view.getAllByText('26,0/32,0 GB').map((node) => node.tagName)).toStrictEqual([
      'SPAN',
      'P',
    ]);
    document.documentElement.lang = 'en';
  });
});
