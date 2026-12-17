import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { GroupLabel } from './group-label.primitive';

describe('GroupLabel', () => {
  test('[GROUPL-BUS-U01] the small name of a group, cut when long and whole as the tooltip, that never shrinks', () => {
    const { container } = render(<GroupLabel label="Fazenda" />);
    expect(container.innerHTML).toBe(
      '<span class="flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint" title="Fazenda">' +
        '<span class="max-w-24 truncate">Fazenda</span></span>',
    );
  });

  test('[GROUPL-BUS-U02] divided, a thin line comes before the name, hidden from who does not see; the mark sits between the two', () => {
    const { container } = render(<GroupLabel divided label="Nuvem" mark={<i>ponto</i>} />);
    expect(container.innerHTML).toBe(
      '<span class="flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint" title="Nuvem">' +
        '<span aria-hidden="true" class="mr-1.5 h-4 w-px bg-line-strong"></span>' +
        '<i>ponto</i><span class="max-w-24 truncate">Nuvem</span></span>',
    );
  });

  test('[GROUPL-BUS-U03] the group in use has its name a tone lighter', () => {
    const { container } = render(<GroupLabel active label="notebook" />);
    expect(container.firstElementChild?.className).toBe(
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-muted',
    );
  });
});
