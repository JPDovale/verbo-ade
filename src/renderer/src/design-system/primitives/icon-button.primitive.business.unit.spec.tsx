import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { IconButton } from './icon-button.primitive';

const NOTHING = (): void => undefined;

/** O botão que o IconButton produz. */
function buttonOf(iconButton: ReactElement): HTMLElement {
  return within(render(iconButton).container).getByRole('button');
}

describe('IconButton', () => {
  test('[ICOBTN-BUS-U01] is a square button with only the icon, named by the label for whoever does not see it', () => {
    const { container } = render(<IconButton icon="close" label="Fechar" onPress={NOTHING} />);
    expect(container.innerHTML).toBe(
      '<button aria-label="Fechar" aria-pressed="false" class="no-drag flex items-center justify-center transition-colors size-10 rounded-md text-muted hover:bg-surface-raised hover:text-text" title="Fechar" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x size-5" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button>',
    );
  });

  test('[ICOBTN-BUS-U02] calls onPress when pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <IconButton icon="settings" label="Configurações" onPress={() => calls.push('press')} />,
    );
    fireEvent.click(button);
    expect(calls).toStrictEqual(['press']);
  });

  test('[ICOBTN-BUS-U03] takes the square or window shape', () => {
    expect(
      buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} shape="square" />).className,
    ).toBe(
      'no-drag flex items-center justify-center transition-colors size-10 rounded-md text-muted hover:bg-surface-raised hover:text-text',
    );
    expect(
      buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} shape="window" />).className,
    ).toBe(
      'no-drag flex items-center justify-center transition-colors h-9 w-11 text-muted hover:bg-surface-raised hover:text-text',
    );
  });

  test('[ICOBTN-BUS-U04] takes the default or danger tone on hover', () => {
    expect(
      buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} tone="default" />).className,
    ).toBe(
      'no-drag flex items-center justify-center transition-colors size-10 rounded-md text-muted hover:bg-surface-raised hover:text-text',
    );
    expect(
      buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} tone="danger" />).className,
    ).toBe(
      'no-drag flex items-center justify-center transition-colors size-10 rounded-md text-muted hover:bg-danger hover:text-text',
    );
  });

  test('[ICOBTN-BUS-U05] when active, is pressed and highlighted whatever the tone', () => {
    const button = buttonOf(
      <IconButton active icon="agents" label="Agentes" onPress={NOTHING} tone="danger" />,
    );
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toBe(
      'no-drag flex items-center justify-center transition-colors size-10 rounded-md bg-surface-raised text-text',
    );
  });

  test('[ICOBTN-BUS-U06] when explicitly not active, is not pressed and keeps the tone', () => {
    const button = buttonOf(
      <IconButton active={false} icon="agents" label="Agentes" onPress={NOTHING} />,
    );
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Agentes');
    expect(button.getAttribute('title')).toBe('Agentes');
    expect(button.className).toBe(
      'no-drag flex items-center justify-center transition-colors size-10 rounded-md text-muted hover:bg-surface-raised hover:text-text',
    );
  });
});
