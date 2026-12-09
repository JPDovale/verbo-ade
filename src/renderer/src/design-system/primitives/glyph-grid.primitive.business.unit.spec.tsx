import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { GlyphGrid, type GlyphGridProps } from './glyph-grid.primitive';

/** A grade com o padrão das specs: nenhuma busca, três sugeridos, o primeiro escolhido. */
function grid(props: Partial<GlyphGridProps> = {}) {
  const chosen: string[] = [];
  const view = render(
    <GlyphGrid
      chosen="bot"
      color="sky"
      empty={<p>nada</p>}
      onChoose={(icon) => chosen.push(icon)}
      query=""
      suggested={['bot', 'rocket', 'bug']}
      {...props}
    />,
  );
  return { ...view, chosen };
}

/** Os nomes dos ícones oferecidos, na ordem. */
function namesOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button'), (button) =>
    button.getAttribute('aria-label'),
  );
}

describe('GlyphGrid', () => {
  test('[GLYPHG-BUS-U01] without a search, the suggested icons in the colour, the chosen one pressed', () => {
    const { container } = grid();
    expect(namesOf(container)).toStrictEqual(['bot', 'rocket', 'bug']);
    expect(container.querySelector('button[aria-pressed="true"]')?.getAttribute('aria-label')).toBe(
      'bot',
    );
    expect(container.querySelector('[data-glyph="bug"]')?.getAttribute('class')).toBe(
      'lucide lucide-bug shrink-0 text-mascot-sky size-5',
    );
    expect(container.textContent).toBe('');
  });

  test('[GLYPHG-BUS-U02] the chosen icon stays ahead even when the list does not have it', () => {
    const { container } = grid({ chosen: 'anchor' });
    expect(namesOf(container)).toStrictEqual(['anchor', 'bot', 'rocket', 'bug']);
  });

  test('[GLYPHG-BUS-U03] the search looks among every Lucide icon: all the words in the name, the ones starting with the first word ahead, 72 at most', () => {
    const { container } = grid({ query: '  Arrow  down ' });
    const [chosen, ...found] = namesOf(container);
    expect(chosen).toBe('bot');
    expect(found.length).toBeGreaterThan(1);
    expect(found.every((name) => name?.includes('arrow') && name.includes('down'))).toBe(true);
    expect(found[0]?.startsWith('arrow')).toBe(true);
    expect(found).toStrictEqual(
      found.toSorted(
        (one, other) =>
          Number(!(one ?? '').startsWith('arrow')) - Number(!(other ?? '').startsWith('arrow')),
      ),
    );
    const [, ...many] = namesOf(grid({ query: 'e' }).container);
    expect(many).toHaveLength(72);
  });

  test('[GLYPHG-BUS-U04] each name found draws its own icon, not the robot', () => {
    const { container } = grid({ chosen: 'arrow-down-a-z', query: 'a-z' });
    const drawn = Array.from(container.querySelectorAll('[data-glyph]'));
    expect(drawn.length).toBeGreaterThan(1);
    expect(drawn.every((glyph) => !glyph.getAttribute('class')?.includes('lucide-bot'))).toBe(true);
    expect(namesOf(container)[0]).toBe('arrow-down-a-z');
  });

  test('[GLYPHG-BUS-U05] a search that finds nothing shows what was given for it, and only the chosen one', () => {
    const { container } = grid({ query: 'zzzz' });
    expect(container.textContent).toBe('nada');
    expect(namesOf(container)).toStrictEqual(['bot']);
  });

  test('[GLYPHG-BUS-U06] clicking an icon chooses it', () => {
    const { container, chosen } = grid();
    fireEvent.click(container.querySelectorAll('button')[1] ?? container);
    expect(chosen).toStrictEqual(['rocket']);
  });
});
