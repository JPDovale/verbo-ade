import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { IconButton } from './icon-button.primitive';

const NOTHING = (): void => undefined;
const BASE =
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40';
const DEFAULT = 'text-faint hover:bg-line hover:text-text';
const DANGER = 'text-faint hover:bg-danger hover:text-canvas';
const ACTIVE = 'bg-line text-text';

/** O botão que o IconButton produz. */
function buttonOf(iconButton: ReactElement): HTMLButtonElement {
  return within(render(iconButton).container).getByRole<HTMLButtonElement>('button');
}

describe('IconButton', () => {
  test('[ICOBTN-BUS-U01] is a square button with only the icon, named by the label for whoever does not see it', () => {
    const { container } = render(<IconButton icon="close" label="Fechar" onPress={NOTHING} />);
    expect(container.innerHTML).toBe(
      `<button aria-label="Fechar" aria-pressed="false" class="${BASE} size-10 rounded-xl ${DEFAULT}" title="Fechar" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x shrink-0 size-5.5" aria-hidden="true" data-icon="close"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button>`,
    );
  });

  test('[ICOBTN-BUS-U02] calls onPress when pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <IconButton icon="settings" label="Configurações" onPress={() => calls.push('press')} />,
    );
    fireEvent.click(button);
    expect(calls).toStrictEqual(['press']);
    expect(button.disabled).toBe(false);
  });

  test('[ICOBTN-BUS-U03] takes the square, window or small shape, with the icon in its size', () => {
    const square = buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} shape="square" />);
    expect(square.className).toBe(`${BASE} size-10 rounded-xl ${DEFAULT}`);
    expect(square.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-x shrink-0 size-5.5',
    );
    const window = buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} shape="window" />);
    expect(window.className).toBe(`${BASE} size-7 rounded-md ${DEFAULT}`);
    expect(window.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-x shrink-0 size-3.5',
    );
    const small = buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} shape="small" />);
    expect(small.className).toBe(`${BASE} size-8 rounded-md ${DEFAULT}`);
    expect(small.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-x shrink-0 size-4',
    );
    const field = buttonOf(<IconButton icon="send" label="x" onPress={NOTHING} shape="field" />);
    expect(field.className).toBe(`${BASE} size-7 rounded-md ${DEFAULT}`);
    expect(field.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-arrow-up shrink-0 size-3.5',
    );
  });

  test('[ICOBTN-BUS-U04] takes the default or danger tone on hover', () => {
    expect(
      buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} tone="default" />).className,
    ).toBe(`${BASE} size-10 rounded-xl ${DEFAULT}`);
    expect(
      buttonOf(<IconButton icon="close" label="x" onPress={NOTHING} tone="danger" />).className,
    ).toBe(`${BASE} size-10 rounded-xl ${DANGER}`);
  });

  test('[ICOBTN-BUS-U05] when active, is pressed and highlighted whatever the tone', () => {
    const button = buttonOf(
      <IconButton active icon="agents" label="Agentes" onPress={NOTHING} tone="danger" />,
    );
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toBe(`${BASE} size-10 rounded-xl ${ACTIVE}`);
  });

  test('[ICOBTN-BUS-U06] when explicitly not active, is not pressed and keeps the tone', () => {
    const button = buttonOf(
      <IconButton active={false} icon="agents" label="Agentes" onPress={NOTHING} />,
    );
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Agentes');
    expect(button.getAttribute('title')).toBe('Agentes');
    expect(button.className).toBe(`${BASE} size-10 rounded-xl ${DEFAULT}`);
  });

  test('[ICOBTN-BUS-U07] when disabled, cannot be pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <IconButton disabled icon="test" label="Testar" onPress={() => calls.push('press')} />,
    );
    fireEvent.click(button);
    expect(button.disabled).toBe(true);
    expect(calls).toStrictEqual([]);
  });

  test('[ICOBTN-BUS-U08] when explicitly enabled, can be pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <IconButton
        disabled={false}
        icon="test"
        label="Testar"
        onPress={() => calls.push('press')}
      />,
    );
    fireEvent.click(button);
    expect(button.disabled).toBe(false);
    expect(calls).toStrictEqual(['press']);
  });

  test('[ICOBTN-BUS-U09] the accent tone fills it with the accent colour, for the main action of a box', () => {
    const button = buttonOf(
      <IconButton icon="send" label="Enviar" onPress={NOTHING} shape="small" tone="accent" />,
    );
    expect(button.className).toBe(
      `${BASE} size-8 rounded-md bg-accent text-chrome hover:brightness-110`,
    );
  });

  test('[ICOBTN-BUS-U10] the positive tone colours it green, for good news that asks for a click', () => {
    const button = buttonOf(
      <IconButton
        icon="update"
        label="Atualizar"
        onPress={NOTHING}
        shape="window"
        tone="positive"
      />,
    );
    expect(button.className).toBe(`${BASE} size-7 rounded-md text-positive hover:bg-line`);
    expect(button.querySelector('svg')?.getAttribute('data-icon')).toBe('update');
  });
});
