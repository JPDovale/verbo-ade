import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Choice } from './choice.primitive';

const NOTHING = (): void => undefined;
const OPTIONS = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'codex', label: 'Codex' },
] as const;

describe('Choice', () => {
  test('[CHOICE-BUS-U01] is a labelled group of buttons, the chosen one pressed and highlighted', () => {
    const { container } = render(
      <Choice label="Provedor" onChange={NOTHING} options={OPTIONS} value="claude" />,
    );
    expect(container.innerHTML).toBe(
      '<fieldset aria-label="Provedor" class="flex w-fit rounded-md border border-border p-0.5"><button aria-pressed="true" class="rounded px-3 py-1 text-sm font-semibold bg-surface-raised text-text" type="button">Claude Code</button><button aria-pressed="false" class="rounded px-3 py-1 text-sm font-semibold text-muted hover:text-text" type="button">Codex</button></fieldset>',
    );
  });

  test('[CHOICE-BUS-U02] marks whichever option is the value as pressed', () => {
    const view = within(
      render(<Choice label="Provedor" onChange={NOTHING} options={OPTIONS} value="codex" />)
        .container,
    );
    expect(view.getByRole('group', { name: 'Provedor' }).childNodes).toHaveLength(2);
    expect(view.getByRole('button', { name: 'Claude Code' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    expect(view.getByRole('button', { name: 'Codex', pressed: true }).className).toBe(
      'rounded px-3 py-1 text-sm font-semibold bg-surface-raised text-text',
    );
  });

  test('[CHOICE-BUS-U03] calls onChange with the value of the option pressed', () => {
    const chosen: string[] = [];
    const view = within(
      render(
        <Choice
          label="Provedor"
          onChange={(value) => chosen.push(value)}
          options={OPTIONS}
          value="claude"
        />,
      ).container,
    );
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    fireEvent.click(view.getByRole('button', { name: 'Claude Code' }));
    expect(chosen).toStrictEqual(['codex', 'claude']);
  });
});
