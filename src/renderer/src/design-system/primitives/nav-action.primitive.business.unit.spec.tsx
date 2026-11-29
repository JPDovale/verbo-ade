import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NavAction } from './nav-action.primitive';

describe('NavAction', () => {
  test('[NAVACT-BUS-U01] is an item as tall as the others, with the icon and the name, which calls onPress', () => {
    const asked: string[] = [];
    const { container } = render(
      <NavAction icon="chats" label="Novo chat" onPress={() => asked.push('chat')} />,
    );
    const button = within(container).getByRole('button', { name: 'Novo chat' });
    expect(button.className.split(' ').filter((name) => name.startsWith('h-'))).toStrictEqual([
      'h-9',
    ]);
    expect(button.querySelector('svg')?.getAttribute('data-icon')).toBe('chats');
    fireEvent.click(button);
    expect(asked).toStrictEqual(['chat']);
  });
});
