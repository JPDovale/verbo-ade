import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { GroupLabel } from './group-label.primitive';

/** As classes de cada parte de um rótulo, na ordem (`null`, a de uma parte sem classe). */
function classesOf(label: Element | null): (string | null)[] {
  return Array.from(label?.children ?? [], (part) => part.getAttribute('class'));
}

describe('GroupLabel', () => {
  test('[GROUPL-BUS-U01] the small name of a group, cut when long and whole as the tooltip, that never shrinks', () => {
    const { container } = render(<GroupLabel label="Fazenda" />);
    expect(container.innerHTML).toBe(
      '<span class="flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint" title="Fazenda">' +
        '<span class="flex size-5 shrink-0 items-center justify-center"></span>' +
        '<span class="max-w-24 truncate">Fazenda</span></span>',
    );
  });

  test('[GROUPL-BUS-U02] divided, a thin line comes before the name, hidden from who does not see; the mark sits between the two', () => {
    const { container } = render(<GroupLabel divided label="Nuvem" mark={<i>ponto</i>} />);
    expect(container.innerHTML).toBe(
      '<span class="flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-faint" title="Nuvem">' +
        '<span aria-hidden="true" class="mr-1.5 h-4 w-px bg-line-strong"></span>' +
        '<i>ponto</i><span class="flex size-5 shrink-0 items-center justify-center"></span>' +
        '<span class="max-w-24 truncate">Nuvem</span></span>',
    );
  });

  test('[GROUPL-BUS-U03] the group in use has its name a tone lighter', () => {
    const { container } = render(<GroupLabel active label="notebook" />);
    expect(container.firstElementChild?.className).toBe(
      'flex h-7 shrink-0 items-center gap-1.5 px-1 text-xs text-muted',
    );
  });

  test('[GROUPL-BUS-U04] the place of the sign is always there, between the mark and the name, with the same classes empty or with a sign: the label keeps its width', () => {
    const bare = render(<GroupLabel divided label="Fazenda" mark={<i>ponto</i>} />).container;
    const signed = render(
      <GroupLabel divided label="Fazenda" mark={<i>ponto</i>} sign={<b>urgente</b>} />,
    ).container;
    expect(classesOf(bare.firstElementChild)).toStrictEqual([
      'mr-1.5 h-4 w-px bg-line-strong',
      null,
      'flex size-5 shrink-0 items-center justify-center',
      'max-w-24 truncate',
    ]);
    expect(classesOf(signed.firstElementChild)).toStrictEqual(classesOf(bare.firstElementChild));
    expect(bare.firstElementChild?.className).toBe(signed.firstElementChild?.className);
    expect(bare.firstElementChild?.children[2]?.innerHTML).toBe('');
    expect(signed.firstElementChild?.children[2]?.innerHTML).toBe('<b>urgente</b>');
  });
});
