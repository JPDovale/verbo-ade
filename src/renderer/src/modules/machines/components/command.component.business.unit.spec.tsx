import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { CommandComponent } from './command.component';

describe('CommandComponent', () => {
  test('[COMMAN-BUS-U01] shows the command in a block of code that can be selected, with the button that copies it beside', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<CommandComponent text="systemctl --user start verbo-ade" />);
    const block = container.querySelector('pre');
    expect(block?.textContent).toBe('systemctl --user start verbo-ade');
    expect(block?.className).toBe(
      'max-h-80 overflow-auto rounded-md bg-chrome px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap text-muted select-text',
    );
    const copy = within(container).getByRole('button', { name: 'Copy the command' });
    expect(copy.querySelector('svg')?.getAttribute('data-icon')).toBe('copy');
  });

  test('[COMMAN-BUS-U02] a command of several lines keeps each on its own, and the button speaks the language of the interface', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <CommandComponent text={'tar -xzf pacote.tar.gz\n./install.sh'} />,
    );
    expect(container.querySelector('pre')?.textContent).toBe(
      'tar -xzf pacote.tar.gz\n./install.sh',
    );
    expect(within(container).getByRole('button', { name: 'Copiar o comando' }).tagName).toBe(
      'BUTTON',
    );
    document.documentElement.lang = 'en';
  });
});
