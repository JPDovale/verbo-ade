import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Button } from './button.primitive';

const NOTHING = (): void => undefined;
const BASE =
  'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40';
const SECONDARY = 'border border-line text-text hover:bg-surface';

/** O botão que o Button produz. */
function buttonOf(button: ReactElement): HTMLButtonElement {
  return within(render(button).container).getByRole<HTMLButtonElement>('button');
}

describe('Button', () => {
  test('[BUTTON-BUS-U01] is a secondary button with only the text by default', () => {
    const { container } = render(<Button onPress={NOTHING}>Salvar</Button>);
    expect(container.innerHTML).toBe(
      `<button class="${BASE} ${SECONDARY}" type="button">Salvar</button>`,
    );
  });

  test('[BUTTON-BUS-U02] shows a small icon before the text', () => {
    const { container } = render(
      <Button icon="add" onPress={NOTHING}>
        Novo
      </Button>,
    );
    expect(container.innerHTML).toBe(
      `<button class="${BASE} ${SECONDARY}" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-plus shrink-0 size-4" aria-hidden="true" data-icon="add"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>Novo</button>`,
    );
  });

  test('[BUTTON-BUS-U03] takes the primary, secondary or quiet variant', () => {
    expect(
      buttonOf(
        <Button onPress={NOTHING} variant="primary">
          a
        </Button>,
      ).className,
    ).toBe(`${BASE} bg-accent text-chrome hover:brightness-110`);
    expect(
      buttonOf(
        <Button onPress={NOTHING} variant="secondary">
          a
        </Button>,
      ).className,
    ).toBe(`${BASE} ${SECONDARY}`);
    expect(
      buttonOf(
        <Button onPress={NOTHING} variant="quiet">
          a
        </Button>,
      ).className,
    ).toBe(`${BASE} text-muted hover:text-text`);
  });

  test('[BUTTON-BUS-U04] calls onPress when pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(<Button onPress={() => calls.push('press')}>Salvar</Button>);
    fireEvent.click(button);
    expect(calls).toStrictEqual(['press']);
    expect(button.disabled).toBe(false);
  });

  test('[BUTTON-BUS-U05] when disabled, cannot be pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <Button disabled onPress={() => calls.push('press')}>
        Salvar
      </Button>,
    );
    fireEvent.click(button);
    expect(button.disabled).toBe(true);
    expect(calls).toStrictEqual([]);
  });

  test('[BUTTON-BUS-U06] when explicitly enabled, can be pressed', () => {
    const calls: string[] = [];
    const button = buttonOf(
      <Button disabled={false} onPress={() => calls.push('press')}>
        Salvar
      </Button>,
    );
    fireEvent.click(button);
    expect(button.disabled).toBe(false);
    expect(calls).toStrictEqual(['press']);
  });
});
