import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ListComponent } from './list.component';

const command = {
  id: 'a',
  command: 'pnpm test',
  cwd: '/work/app',
  since: '2026-12-05T10:00:00.000Z',
};

describe('ListComponent', () => {
  test('[CMLSTC-BUS-U01] shows the running commands and then the waiting ones, each with its folder', () => {
    document.documentElement.lang = 'en';
    const lane = { running: [command], waiting: [{ ...command, id: 'b', command: 'vitest' }] };
    const { container, unmount } = render(<ListComponent lane={lane} />);
    expect(container.textContent).toBe('pnpm test/work/appvitest/work/app');
    unmount();
  });

  test('[CMLSTC-BUS-U02] an empty queue says so', () => {
    document.documentElement.lang = 'pt';
    const { container, unmount } = render(<ListComponent lane={{ running: [], waiting: [] }} />);
    expect(container.textContent).toBe('Nenhum comando na fila agora.');
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[CMLSTC-BUS-U03] a command that waits only for the limit of the machine is marked machine; one that waits for its project is not', () => {
    document.documentElement.lang = 'en';
    const lane = {
      running: [command],
      waiting: [
        { ...command, id: 'b', command: 'vitest', waitsFor: 'machine' as const },
        { ...command, id: 'c', command: 'eslint', waitsFor: 'project' as const },
        { ...command, id: 'd', command: 'tsc' },
      ],
    };
    const { container, unmount } = render(<ListComponent lane={lane} />);
    expect(container.textContent).toBe(
      'pnpm test/work/appvitest/work/appmachineeslint/work/apptsc/work/app',
    );
    unmount();
  });

  test('[CMLSTC-BUS-U04] the mark of the machine in Portuguese', () => {
    document.documentElement.lang = 'pt';
    const lane = {
      running: [],
      waiting: [
        { ...command, waitsFor: 'machine' as const },
        { ...command, id: 'b' },
      ],
    };
    const { container, unmount } = render(<ListComponent lane={lane} />);
    expect(container.textContent).toBe('pnpm test/work/appmáquinapnpm test/work/app');
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[CMLSTC-BUS-U05] a long command and a long folder show whole on hover; the folder is cut from its start, its end in view', () => {
    document.documentElement.lang = 'en';
    const long = {
      ...command,
      command:
        'pnpm exec vitest run src/renderer/src/modules/commands/components/list.component.business.unit.spec.tsx',
      cwd: '/home/ana/.verbo-ade/sandboxes/checkout-with-the-new-payment-provider/packages/web',
    };
    const { container, unmount } = render(
      <ListComponent lane={{ running: [long], waiting: [] }} />,
    );
    const view = within(container);
    const folder = view.getByText(long.cwd);
    expect(view.getByText(long.command).getAttribute('title')).toBe(long.command);
    expect(folder.tagName).toBe('BDI');
    expect(folder.parentElement?.getAttribute('title')).toBe(long.cwd);
    expect(folder.parentElement?.getAttribute('dir')).toBe('rtl');
    expect(folder.parentElement?.getAttribute('class')).toBe(
      'block min-w-0 truncate text-left text-xs text-faint',
    );
    unmount();
  });
});
