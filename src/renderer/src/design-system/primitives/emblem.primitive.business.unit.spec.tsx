import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Emblem } from './emblem.primitive';

describe('Emblem', () => {
  test('[EMBLEM-BUS-U01] draws the star in the colour of the text, described, in the small size', () => {
    const { container } = render(<Emblem description="Verbo ADE" size="small" />);
    expect(container.innerHTML).toBe(
      '<svg aria-label="Verbo ADE" class="shrink-0 fill-current text-text size-4" role="img" viewBox="0 0 32 32"><path d="M15 1 Q16.1 9.85 25 10.5 Q17.6 13.47 15 31 Q12.86 15.07 7 16.5 Q14.09 10.52 15 1 Z"></path></svg>',
    );
  });

  test('[EMBLEM-BUS-U02] draws the star in the hero size', () => {
    const { container } = render(<Emblem description="Verbo ADE" size="hero" />);
    expect(container.firstElementChild?.getAttribute('class')).toBe(
      'shrink-0 fill-current text-text size-20',
    );
  });
});
