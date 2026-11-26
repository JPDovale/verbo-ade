import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Hero } from './hero.pattern';

describe('Hero', () => {
  test('[HERO-BUS-U01] opens with the mark, the name, the title and what comes below, stacked closely', () => {
    const { container } = render(
      <Hero mark="/imago.svg" name="Imago ADE" title="Bem-vindo">
        <span>abaixo</span>
      </Hero>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-2 items-center">' +
        '<img alt="Imago ADE" class="size-32 transition duration-300 hover:drop-shadow-glow" draggable="false" src="/imago.svg">' +
        '<p class="text-sm font-semibold text-muted">Imago ADE</p>' +
        '<p class="px-3 py-4 text-center text-3xl font-bold max-md:text-xl text-text">Bem-vindo</p>' +
        '<span>abaixo</span>' +
        '</div>',
    );
  });

  test('[HERO-BUS-U02] describes the mark by the name and needs nothing below', () => {
    const { container } = render(<Hero mark="/marca.svg" name="Outro" title="Título" />);
    const view = within(container);
    expect(view.getByRole('img').getAttribute('alt')).toBe('Outro');
    expect(view.getByAltText('Outro').getAttribute('src')).toBe('/marca.svg');
    expect(container.querySelector('div')?.childNodes).toHaveLength(3);
    expect(view.getByText('Título').nodeName).toBe('P');
  });
});
