import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Sidebar } from './sidebar.primitive';

describe('Sidebar', () => {
  test('[SIDEBR-BUS-U01] is a navigation named by the label, a floating rounded frame on the left that scrolls', () => {
    const { container } = render(
      <Sidebar label="Agentes">
        <span>um</span>
        <span>dois</span>
      </Sidebar>,
    );
    expect(container.innerHTML).toBe(
      '<nav aria-label="Agentes" class="flex w-64 shrink-0 flex-col overflow-y-auto rounded-xl border border-line bg-canvas"><span>um</span><span>dois</span></nav>',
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
      Array.from(within(container).getByRole('navigation').children).map(
        (part) => part.textContent,
      ),
    ).toStrictEqual(['Agentes', 'Salas']);
  });
});
