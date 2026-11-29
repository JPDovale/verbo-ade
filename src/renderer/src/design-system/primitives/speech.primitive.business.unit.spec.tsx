import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Speech } from './speech.primitive';

describe('Speech', () => {
  test('[SPEECH-BUS-U01] shows who speaks, the note beside the name and what they said, under a name of its own', () => {
    const { container } = render(
      <Speech action={<button type="button">parar</button>} avatar="R" detail="→ Vega" name="Rigel">
        olá
      </Speech>,
    );
    expect(within(container).getByRole('article').getAttribute('aria-label')).toBe('Rigel → Vega');
    expect(container.textContent).toBe('RRigel→ Vegapararolá');
  });

  test('[SPEECH-BUS-U02] without a note it goes by the name', () => {
    const { container } = render(
      <Speech avatar="R" name="Rigel">
        faça
      </Speech>,
    );
    expect(within(container).getByRole('article').getAttribute('aria-label')).toBe('Rigel');
    expect(within(container).getByText('faça').getAttribute('class')).toBe(
      'flex min-w-0 flex-col gap-2',
    );
  });
});
