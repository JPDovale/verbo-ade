import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { SettingRow } from './setting-row.pattern';

describe('SettingRow', () => {
  test('[SETROW-BUS-U01] is a card row: the title and the faint description on the left, the control on the right', () => {
    const { container } = render(
      <SettingRow description="As cores do app." title="Tema">
        <span>controle</span>
      </SettingRow>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5">' +
        '<div class="flex flex-col gap-0 items-start">' +
        '<span class="min-w-0 truncate text-xs text-text">Tema</span>' +
        '<span class="min-w-0 truncate text-xs text-faint">As cores do app.</span></div>' +
        '<div aria-hidden="true" class="flex-1"></div><span>controle</span></div>',
    );
  });
});
