import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { BootComponent } from './boot.component';

describe('BootComponent', () => {
  test('[BOOT-BUS-U01] is a sketch of the work section with no text: a sidebar with two groups and an empty window, in the area of the windows of the work', () => {
    const { container } = render(<BootComponent collapsed={false} />);
    const sidebar = within(container).getByRole('navigation', { name: 'Verbo ADE' });
    expect(container.textContent).toBe('');
    expect(sidebar.querySelectorAll('[aria-hidden="true"]').length).toBe(2);
    expect(container.children).toHaveLength(2);
    expect(container.children[1]?.className).toBe('flex min-h-0 min-w-0 basis-0 grow-48 flex-row');
    expect(container.children[1]?.children[0]?.className).toBe(
      'relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-line glass motion-safe:not-in-data-frame:animate-enter',
    );
  });

  test('[BOOT-BUS-U02] with the sidebar collapsed, the sketch of it collapses too, and the area of the windows stays', () => {
    const { container } = render(<BootComponent collapsed />);
    expect(container.querySelector('nav')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('nav')?.className).toBe(
      'flex shrink-0 overflow-hidden transition-all duration-200 ease-out w-0 opacity-0',
    );
    expect(Array.from(container.children, (part) => part.tagName)).toStrictEqual(['NAV', 'DIV']);
  });
});
