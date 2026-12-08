import { fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { useDraft } from '../hooks/use-draft.hook';
import { LookComponent } from './look.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';

/** O componente com um rascunho de verdade, sorteado sempre na primeira opção. */
function Harness() {
  const editor = useDraft([], () => 0);
  return <LookComponent editor={editor} />;
}

/** Os nomes das opções escolhidas. */
function pressedOf(container: HTMLElement) {
  return within(container)
    .getAllByRole('button', { pressed: true })
    .map((button) => button.getAttribute('aria-label'));
}

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

/** Os nomes dos ícones oferecidos, na ordem. */
function iconsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button [data-glyph]'), (glyph) =>
    glyph.getAttribute('data-glyph'),
  );
}

/** As classes do desenho de um ícone oferecido. */
function classOf(container: HTMLElement, name: string) {
  return container.querySelector(`button [data-glyph="${name}"]`)?.getAttribute('class') ?? '';
}

describe('LookComponent', () => {
  test('[LOOK-BUS-U01] loose on the screen: the search, the suggested icons drawn in the chosen colour, and the sixteen colour circles', () => {
    const { container } = render(<Harness />);
    const view = within(container);
    expect(view.getByText('Icon').tagName).toBe('P');
    expect(view.getByText('Colour').tagName).toBe('P');
    expect(view.getByRole('textbox').getAttribute('placeholder')).toBe(
      'Search an icon by its name in English: bug, rocket, book…',
    );
    expect(iconsOf(container)).toHaveLength(60);
    expect(iconsOf(container).slice(0, 3)).toStrictEqual(['bot', 'code', 'terminal']);
    expect(view.getAllByRole('button')).toHaveLength(76);
    expect(pressedOf(container)).toStrictEqual(['bot', 'Red']);
    expect(classOf(container, 'rocket').endsWith('shrink-0 text-mascot-red size-5')).toBe(true);
  });

  test('[LOOK-BUS-U02] choosing an icon marks it', () => {
    const { container } = render(<Harness />);
    fireEvent.click(within(container).getByRole('button', { name: 'rocket' }));
    expect(pressedOf(container)).toStrictEqual(['rocket', 'Red']);
  });

  test('[LOOK-BUS-U03] the search looks among all the Lucide icons, the ones starting with the word first, and the chosen one stays ahead', () => {
    const { container } = render(<Harness />);
    const view = within(container);
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'git' } });
    const [chosen, first, ...rest] = iconsOf(container);
    expect(chosen).toBe('bot');
    expect(first?.startsWith('git')).toBe(true);
    expect(rest.every((name) => name?.includes('git'))).toBe(true);
    fireEvent.change(view.getByRole('textbox'), { target: { value: 'zzzz' } });
    expect(view.getByText('No icon with that name.').tagName).toBe('P');
    expect(iconsOf(container)).toStrictEqual(['bot']);
  });

  test('[LOOK-BUS-U04] choosing a colour marks it and repaints the icons', () => {
    const { container } = render(<Harness />);
    fireEvent.click(within(container).getByRole('button', { name: 'Mint' }));
    expect(pressedOf(container)).toStrictEqual(['bot', 'Mint']);
    expect(classOf(container, 'zap').endsWith('shrink-0 text-mascot-mint size-5')).toBe(true);
  });
});
