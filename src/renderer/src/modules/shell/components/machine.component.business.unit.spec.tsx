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
    expect(button.textContent).toBe('CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB');
    expect(tonesOf(button)).toStrictEqual(['fill-positive', 'fill-positive']);
    expect(within(button).getByText('25%').className).toBe(
      'inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums',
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
      'inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums',
    );
    expect(view.getAllByText('26,0/32,0 GB').map((node) => node.tagName)).toStrictEqual([
      'SPAN',
      'P',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U05] in the button the CPU keeps the width of 100% from 0 to 100%, the number right after its name and the room left after it: what comes after does not move', () => {
    document.documentElement.lang = 'en';
    const idle = render(<MachineComponent usage={{ ...calm, cpu: 0 }} />);
    const nine = render(<MachineComponent usage={{ ...calm, cpu: 9 }} />);
    const twelve = render(<MachineComponent usage={{ ...calm, cpu: 12 }} />);
    const full = render(<MachineComponent usage={{ ...calm, cpu: 100 }} />);
    expect(within(idle.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>0%</span>',
    );
    expect(within(nine.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
    expect(within(twelve.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>12%</span>',
    );
    expect(within(full.container).getByText('CPU').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>100%</span>',
    );
    expect(within(full.container).getByRole('button').getAttribute('aria-label')).toBe(
      'Machine usage',
    );
  });

  test('[SHMCHC-BUS-U06] in the button the memory keeps the width of the whole memory in use, 9.0 or 12.0 of 32.0 GB, right after its name', () => {
    document.documentElement.lang = 'en';
    const nine = render(
      <MachineComponent usage={{ ...calm, memory: { used: 9 * GB, total: 32 * GB } }} />,
    );
    const twelve = render(<MachineComponent usage={calm} />);
    expect(within(nine.container).getByText('RAM').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">32.0/32.0 GB</span>9.0/32.0 GB</span>',
    );
    expect(within(twelve.container).getByText('RAM').nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">32.0/32.0 GB</span>12.0/32.0 GB</span>',
    );
  });

  test('[SHMCHC-BUS-U07] opened, the CPU and the memory in percent keep the width of 100%, to the right', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<MachineComponent usage={{ ...calm, cpu: 9 }} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Machine usage' }));
    // A linha da CPU fica em cima da barra, que fica em cima dos núcleos.
    const cpu = view.getByText('8 cores').previousElementSibling?.previousElementSibling;
    expect(cpu?.lastElementChild?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
    expect(view.getByText('Memory').nextElementSibling?.nextElementSibling?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>38%</span>',
    );
  });

  test('[SHMCHC-BUS-U08] with a name, the button carries the short name before the meters and says whose usage it is; the one in focus stands out, and the details open with the whole name and the dot of the connection', () => {
    document.documentElement.lang = 'en';
    const machine = { name: 'Fazenda de build', state: 'connected', error: null } as const;
    const { container, rerender } = render(
      <MachineComponent machine={{ ...machine, focused: true }} usage={calm} />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Usage of Fazenda de build' });
    expect(button.textContent).toBe('Fazenda de …CPU100%25%RAM32.0/32.0 GB12.0/32.0 GB');
    expect(within(button).getByText('Fazenda de …').className).toBe(
      'min-w-0 truncate text-xs text-text',
    );
    fireEvent.click(button);
    expect(view.getByText('Fazenda de build').getAttribute('title')).toBe('Fazenda de build');
    expect(view.getByRole('img', { name: 'Connected' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-positive',
    );
    expect(view.getByText('8 cores').className).toBe('text-xs text-faint');
    rerender(<MachineComponent machine={{ ...machine, focused: false }} usage={calm} />);
    expect(within(button).getByText('Fazenda de …').className).toBe(
      'min-w-0 truncate text-xs text-faint',
    );
  });

  test('[SHMCHC-BUS-U09] a named machine with no connection shows its name with the dot of the state instead of the meters, and the details say the state and what ssh said', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <MachineComponent
        machine={{
          name: 'Nuvem',
          state: 'unauthorized',
          error: 'Permission denied (publickey).',
          focused: false,
        }}
        usage={null}
      />,
    );
    const view = within(container);
    const button = view.getByRole('button', { name: 'Uso de Nuvem' });
    expect(button.textContent).toBe('Acesso negadoNuvem');
    expect(button.querySelectorAll('rect')).toHaveLength(0);
    fireEvent.click(button);
    expect(view.getByText('Acesso negado', { selector: 'p' }).className).toBe('text-xs text-muted');
    expect(view.getByText('Permission denied (publickey).').className).toBe('text-xs text-faint');
    document.documentElement.lang = 'en';
  });

  test('[SHMCHC-BUS-U10] a connected machine whose usage did not read says so; bare, only the details show, with no button', () => {
    document.documentElement.lang = 'en';
    const machine = { name: 'Porão', state: 'connected', error: null, focused: false } as const;
    const unread = render(<MachineComponent bare machine={machine} usage={null} />);
    expect(within(unread.container).queryByRole('button')).toBe(null);
    expect(within(unread.container).getByText('No usage reading now.').className).toBe(
      'text-xs text-muted',
    );
    const read = render(<MachineComponent bare machine={machine} usage={loaded} />);
    expect(within(read.container).queryByRole('button')).toBe(null);
    expect(within(read.container).getByText('1 core').className).toBe('text-xs text-faint');
    expect(within(read.container).getByText('Porão').tagName).toBe('SPAN');
  });
});
