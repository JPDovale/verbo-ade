import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Tag } from './tag.primitive';

describe('Tag', () => {
  test('[TAG0-BUS-U01] the value in code letters, and the x asks to take it away', () => {
    const asked: string[] = [];
    const { container } = render(
      <Tag onRemove={() => asked.push('remove')} removeLabel="Tirar vitest" value="vitest" />,
    );
    const view = within(container);
    expect(view.getByText('vitest').parentElement?.className.includes('font-mono')).toBe(true);
    fireEvent.click(view.getByRole('button', { name: 'Tirar vitest' }));
    expect(asked).toStrictEqual(['remove']);
  });
});
