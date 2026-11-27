import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sidebar } from './sidebar.primitive';

const OPEN =
  'flex shrink-0 overflow-hidden rounded-xl border-line bg-canvas transition-all duration-200 ease-out mr-2 w-80 border opacity-100';

describe('Sidebar', () => {
  test('[SIDEBR-BUS-U01] is a navigation named by the label, a floating rounded frame on the left that scrolls', () => {
    const { container } = render(
      <Sidebar label="Agentes">
        <span>um</span>
        <span>dois</span>
      </Sidebar>,
    );
    expect(container.innerHTML).toBe(
      `<nav aria-label="Agentes" class="${OPEN}"><div class="flex w-80 shrink-0 flex-col overflow-y-auto"><span>um</span><span>dois</span></div></nav>`,
    );
  });

  test('[SIDEBR-BUS-U02] holds its sections one under the other', () => {
    const { container } = render(
      <Sidebar label="Agentes">
        <section>Agentes</section>
        <section>Salas</section>
      </Sidebar>,
    );
    expect(
      Array.from(within(container).getByRole('navigation').firstElementChild?.children ?? []).map(
        (part) => part.textContent,
      ),
    ).toStrictEqual(['Agentes', 'Salas']);
  });

  test('[SIDEBR-BUS-U03] collapsed, slides its width down to nothing and leaves the way of the keyboard', () => {
    const { container } = render(
      <Sidebar collapsed label="Agentes">
        <section>Agentes</section>
      </Sidebar>,
    );
    const nav = container.querySelector('nav');
    expect(nav?.className).toBe(
      'flex shrink-0 overflow-hidden rounded-xl border-line bg-canvas transition-all duration-200 ease-out w-0 border-0 opacity-0',
    );
    expect(nav?.getAttribute('aria-hidden')).toBe('true');
    expect(nav?.hasAttribute('inert')).toBe(true);
  });
});
