import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Screen } from './screen.primitive';

describe('Screen', () => {
  test('[SCREEN-BUS-U01] is the main landmark, centring its children in a column', () => {
    const { container } = render(<Screen>conteúdo</Screen>);
    expect(container.innerHTML).toBe(
      '<main class="flex min-h-screen flex-col items-center justify-center pb-20">conteúdo</main>',
    );
  });
});
