import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Audio } from './audio.primitive';

describe('Audio', () => {
  test('[AUDIO-BUS-U01] plays the source with the controls of the system, named for who does not see it', () => {
    const { container } = render(<Audio label="Ouvir" source="blob:gravacao" />);
    const audio = container.querySelector('audio');
    expect([
      audio?.getAttribute('src'),
      audio?.getAttribute('aria-label'),
      audio?.hasAttribute('controls'),
      audio?.getAttribute('class'),
    ]).toStrictEqual(['blob:gravacao', 'Ouvir', true, 'h-8 w-full']);
  });
});
